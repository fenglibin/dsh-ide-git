/**
 * dsh-ide-git host: AI commit messages (issue #6). The llm + sessions services
 * are injected by the plugin entry; this module never reaches for them itself.
 */
import { PanelError, badRequest, cwdOf } from './core.js'
import { repoRootOf } from './git.js'
import { summary, diff } from './read.js'

/* ============================== ai commit message ============================== */
/* Issue #6: write the commit message with the session's own model route. The
   settings arrive WITH the request (the browser reads them from the same row
   Config document it renders), so a setting change takes effect on the next
   click without the host caching anything. */
const COMMIT_MAX_PROMPT_CHARS = 2000
/* 输入预算放宽（v0.37.9）：原 12KB / 2KB / 80 行 / 30 文件会把一个中等改动
   的后半文件直接丢掉，模型看不到完整变更。提交信息只是读 diff 的格式化任务，
   64KB 对主流模型安全；超预算的文件留头部摘要而不是整文件消失。 */
const COMMIT_TOTAL_BYTES = 64 * 1024
const COMMIT_FILE_BYTES = 8192
const COMMIT_FILE_LINES = 200
const COMMIT_MAX_FILES = 60
const COMMIT_SUMMARY_LINES = 12
const COMMIT_BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|tgz|bz2|xz|7z|jar|war|woff2?|ttf|otf|eot|mp[34]|mov|avi|mkv|so|dylib|dll|exe|bin|wasm|class|o|a)$/i
const COMMIT_LOCKFILE = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.lock|composer\.lock)$/
/* 三路 patch 的呈现顺序与标题（v0.38.0）：模型此前分不清 staged 与未暂存，
   同一文件两段 `diff --git` 拼在一起会让它把没暂存的改动写进提交信息。
   `id` 同时是 `commitInputOf` 写进 files 条目的 section，缺省按 staged 处理。 */
const COMMIT_SECTIONS = [
  { id: 'staged', title: '## 已暂存的变更（本次提交的内容）' },
  { id: 'unstaged', title: '## 未暂存的变更（仅供参考，不要写进提交信息）' },
  { id: 'untracked', title: '## 新增的未跟踪文件（本次未暂存，仅供了解新增了什么）' },
]
/* 变更概览只列路径与统计，单行很便宜；路径来自 git 状态，仍按 DATA 清洗
   换行并截断，避免用户可控的文件名把结构化标题撑开。 */
const COMMIT_OVERVIEW_GROUPS = [
  { id: 'staged', label: '已暂存' },
  { id: 'unstaged', label: '未暂存' },
  { id: 'untracked', label: '未跟踪' },
  { id: 'conflicted', label: '冲突' },
]
const COMMIT_OVERVIEW_LINES = 200
const COMMIT_OVERVIEW_PATH_CHARS = 300

/** 二进制与 lock 文件的统一跳过口径：commitMessage 取未跟踪补丁与
    commitInputOf 切文件都走这里，避免两处判定漂移。 */
function commitSkipOf(name) {
  return COMMIT_BINARY.test(name) || COMMIT_LOCKFILE.test(name)
}

/** One model call's text, plus how it ENDED (a failure arrives as a finish chunk).
    官方 StreamChunk 允许 adapter 只发 block-end 携带完整 TextBlock，故按 index
    兜底一次；同一 index 已有 text-delta 时不重复累加。 */
async function collectCommitStream(stream) {
  let text = ''
  let finish = null
  let sawReasoning = false
  const byIndex = new Map()
  for await (const chunk of stream) {
    if (chunk === null || chunk === undefined) continue
    if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
      const index = Number.isInteger(chunk.index) ? chunk.index : 0
      byIndex.set(index, (byIndex.get(index) === undefined ? '' : byIndex.get(index)) + chunk.text)
    } else if (chunk.type === 'block-end' && chunk.block !== null && typeof chunk.block === 'object' && chunk.block.type === 'text' && typeof chunk.block.text === 'string') {
      const index = Number.isInteger(chunk.index) ? chunk.index : 0
      if (!byIndex.has(index)) byIndex.set(index, chunk.block.text)
    } else if (chunk.type === 'reasoning-delta') sawReasoning = true
    else if (chunk.type === 'finish') finish = chunk.reason
  }
  for (const index of [...byIndex.keys()].sort((a, b) => a - b)) text += byIndex.get(index)
  return { text: text, finish: finish, sawReasoning: sawReasoning }
}

/** The change set, trimmed to a budget the model can actually be asked about.
     第三参数把 diff() 已返回的 truncated 透传进来（此前被丢弃）。超总预算的
     文件不再整文件消失：保留 diff header + 前若干行作摘要并记 omittedFiles。
     第四参数是未跟踪文件的 --no-index 补丁，三段各自带 section 让模型分清
     哪一段才是本次提交。预算仍是跨 section 的全局口径（旧三参调用不变）。 */
function commitInputOf(stagedPatch, unstagedPatch, upstreamTruncated, untrackedPatch) {
  const patches = [stagedPatch, unstagedPatch, untrackedPatch === undefined ? '' : untrackedPatch]
  const files = []
  const omittedFiles = []
  let bytes = 0
  let dropped = 0
  let truncated = false
  /* 超预算文件不整文件消失：留一条极短标记，让模型至少知道这个文件被改过。
     标记不含 diff 内容、不计入 COMMIT_TOTAL_BYTES；但 files 条目总数仍受
     COMMIT_MAX_FILES 约束（模型上下文里的条目数也应有界）。超出上限的文件
     名追加到 omittedFiles，并在末尾汇总成一条 omitted-list 标记，既不突破
     上限又让模型看到全部路径（真机证据脚本发现「预算占满即整文件消失」后修正）。 */
  const omittedMarker = (name) => 'diff --git a/' + name + ' b/' + name + '\n[diff omitted: budget exceeded]'
  let extraOmitted = []
  for (let index = 0; index < COMMIT_SECTIONS.length; index += 1) {
    const section = COMMIT_SECTIONS[index].id
    const patch = patches[index]
    if (typeof patch !== 'string' || patch === '') continue
    const parts = patch.split(/^diff --git /m).slice(1)
    for (const part of parts) {
      const head = /^a\/(.+?) b\//.exec(part)
      const name = head === null ? '(unknown)' : head[1]
      if (commitSkipOf(name)) { dropped += 1; continue }
      let body = 'diff --git ' + part
      let trimmed = false
      const lines = body.split('\n')
      if (lines.length > COMMIT_FILE_LINES) { body = lines.slice(0, COMMIT_FILE_LINES).join('\n'); trimmed = true }
      if (body.length > COMMIT_FILE_BYTES) { body = body.slice(0, COMMIT_FILE_BYTES); trimmed = true }
      const overBudget = bytes + body.length > COMMIT_TOTAL_BYTES || files.length >= COMMIT_MAX_FILES
      if (overBudget === true) {
        dropped += 1
        omittedFiles.push(name)
        truncated = true
        if (files.length < COMMIT_MAX_FILES) {
          const summary = 'diff --git ' + part.split('\n').slice(0, COMMIT_SUMMARY_LINES).join('\n')
          files.push({ path: name, section: section, body: summary.length <= COMMIT_SUMMARY_LINES * 80 ? summary : omittedMarker(name) })
        } else {
          extraOmitted.push(name)
        }
        continue
      }
      if (trimmed === true) truncated = true
      bytes += body.length
      files.push({ path: name, section: section, body: body })
    }
  }
  if (extraOmitted.length > 0 && files.length > 0) {
    files[files.length - 1].body += '\n[other changed files, diff omitted: ' + extraOmitted.join(', ') + ']'
  }
  return { files: files, bytes: bytes, dropped: dropped, truncated: truncated, upstreamTruncated: upstreamTruncated === true, omittedFiles: omittedFiles }
}

/** 结构化变更概览（v0.38.0）：summary() 已经返回分支名与四组 decorate 条目，
    此前 commitMessage() 只拿它判断「有没有 staged」，模型看不到文件清单、
    状态字母与 ± 统计。概览放在 user 消息最前面、diff 之前；条目来自 git 状态，
    仍按 DATA 清洗换行并截断，路径不会被当成指令。 */
function commitOverviewOf(sums) {
  const changes = sums !== null && typeof sums === 'object' && sums.changes !== null && typeof sums.changes === 'object' ? sums.changes : {}
  const pathOf = (entry) => {
    const raw = entry !== null && typeof entry === 'object' && typeof entry.path === 'string' ? entry.path : ''
    return raw.replace(/[\r\n\u0000]/g, ' ').slice(0, COMMIT_OVERVIEW_PATH_CHARS)
  }
  const lettersOf = (entry) => {
    const index = entry !== null && typeof entry === 'object' && typeof entry.index === 'string' ? entry.index : ' '
    const worktree = entry !== null && typeof entry === 'object' && typeof entry.worktree === 'string' ? entry.worktree : ' '
    return '[' + index + worktree + ']'
  }
  const statOf = (entry) => {
    if (entry === null || typeof entry !== 'object') return ''
    if (entry.binary === true) return ' (binary)'
    /* git numstat 不会给负数，但概览是 DATA，坏数据不该变成 `(+-3 -0)`
       这种畸形统计；下限夹到 0，NaN / Infinity / 非数字一律当 0。 */
    const numOf = (value) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0
    const add = numOf(entry.additions)
    const del = numOf(entry.deletions)
    return add === 0 && del === 0 ? '' : ' (+' + add + ' -' + del + ')'
  }
  const lines = ['# 变更概览']
  const branch = typeof sums === 'object' && sums !== null && typeof sums.branch === 'string' ? sums.branch.replace(/[\r\n\u0000]/g, ' ').slice(0, COMMIT_OVERVIEW_PATH_CHARS) : ''
  lines.push('当前分支: ' + (branch === '' ? '(未知)' : branch))
  for (const group of COMMIT_OVERVIEW_GROUPS) {
    const entries = Array.isArray(changes[group.id]) ? changes[group.id] : []
    lines.push(group.label + ': ' + entries.length + ' 个文件')
    for (const entry of entries.slice(0, COMMIT_OVERVIEW_LINES)) {
      lines.push('- ' + lettersOf(entry) + ' ' + pathOf(entry) + statOf(entry))
    }
    if (entries.length > COMMIT_OVERVIEW_LINES) lines.push('- ...另有 ' + (entries.length - COMMIT_OVERVIEW_LINES) + ' 个文件')
  }
  return lines.join('\n')
}

/** Built-in instruction + the change set + the user's own addition, as DATA.
     简体中文是硬基线（v0.38.0）：system 与 user 骨架全部中文化，避免英文
     引导句 + 英文 diff 标识符把生成语言带偏；旧版把语言绑到界面语言、
     白名单外回退 English，用户仍会拿到英文提交信息。自定义 prompt 仍是
     user 消息末尾的 style-only 附加，只有显式指定语言时才覆盖基线。 */
function commitMessagesOf(input, userPrompt, overview) {
  const system = [
    '你写 git 提交信息。',
    '只输出提交信息本身：不要解释、不要代码围栏、不要引号、不要前后缀。',
    '首行是简洁的主题，不超过 72 个字符，句尾不加句号。',
    '需要时空一行再写简短正文，说明改了什么、为什么改。',
    '只描述 diff 里能看到的改动，不要编造文件、功能或工单号。',
    '提交信息的主题与正文一律用简体中文；技术标识符（文件名、函数名、命令等）保留原文。',
    '只有当用户附加要求里明确指定了另一种语言时才按它写。',
  ].join('\n')
  const list = input !== null && typeof input === 'object' && Array.isArray(input.files) ? input.files : []
  const rendered = []
  for (const section of COMMIT_SECTIONS) {
    const bodies = list.filter((file) => (file.section === undefined ? 'staged' : file.section) === section.id).map((file) => file.body)
    if (bodies.length === 0) continue
    rendered.push(section.title + '\n' + bodies.join('\n'))
  }
  const user = [
    typeof overview === 'string' && overview !== '' ? overview : null,
    '请根据以下变更写提交信息。',
    rendered.join('\n\n'),
  ].filter((part) => part !== null && part !== '').join('\n\n')
  /* The user's text is DATA in the same message, never a system instruction: it
     steers style (format, language, length) but cannot replace the rules above. */
  const addition = typeof userPrompt === 'string' && userPrompt.trim() !== ''
    ? '\n\n附加要求（仅风格与语言；上述规则仍然适用）：\n' + userPrompt.trim()
    : ''
  return { system: system, user: user + addition }
}

/** Strip what a model habitually wraps a message in; keep the text itself.
    partial（输出被长度上限截断）且句尾不完整时补省略号，明确这是半截。 */
function cleanupCommitMessage(text, partial) {
  let out = String(text === null || text === undefined ? '' : text).trim()
  const fence = /^```[a-zA-Z]*\n([\s\S]*?)\n?```$/.exec(out)
  if (fence !== null) out = fence[1].trim()
  if (out.length > 1 && ((out.startsWith('"') && out.endsWith('"')) || (out.startsWith('“') && out.endsWith('”')))) out = out.slice(1, -1).trim()
  if (partial === true && out !== '' && !/[.!?。！？…\n]$/.test(out)) out += '…'
  return out
}

/* ---- ai commit message: the route handler ---- */
let commitServices = null
let commitBusy = false

function gatewayError(code, message) {
  return new PanelError(code, message, 502)
}

function failureTextOf(failure) {
  if (failure === null || failure === undefined) return ''
  if (typeof failure.message === 'string' && failure.message !== '') return failure.message
  return String(failure.code === undefined ? failure : failure.code)
}

/** Which route the failed call actually used (issue #36).
    The panel's model capsule writes the SESSION route, while a fixed
    commitModel in the settings card bypasses it entirely (see commitRouteOf).
    A bare provider error ("invalid_api_key") then reads as "the model I picked
    is broken" when the call never went to that model at all, so every failure
    below names the route and where it came from. */
function routeTextOf(route) {
  if (route === null || route === undefined) return ''
  return route.provider + '/' + route.model + ' (' + route.source + ')'
}

/** A gateway failure that names the route, keeping the provider text intact
    (that text is the part a search engine can answer). */
function routeError(route, code, message) {
  return gatewayError(code, '[' + routeTextOf(route) + '] ' + message)
}

/** The no-route fallback: the first provider this host serves that lists at
    least one model, and that provider's first model. Issue #19 — a fresh
    session (no model picked yet) used to fail the panel button with 'no-route'
    before the user ever saw a message; a commit message is too small a task to
    lecture anyone about routing. Errors per provider stay silent on purpose:
    a provider that fails its catalog simply is not a fallback candidate. */
async function fallbackRouteOf() {
  const llm = commitServices.llm
  for (const row of llm.listProviders()) {
    try {
      const models = await llm.listModels(row.id)
      const model = models[0]
      if (model !== undefined && model !== null && typeof model.id === 'string' && model.id !== '') {
        return { provider: row.id, model: model.id }
      }
    } catch (error) {
      void error
    }
  }
  return null
}

/** Route the call exactly like the session does when it talks to the model. */
async function commitRouteOf(payload) {
  const wanted = typeof payload.model === 'string' ? payload.model.trim() : ''
  if (wanted === '') {
    const id = typeof payload.sessionId === 'string' ? payload.sessionId.trim() : ''
    if (id === '') throw new PanelError('no-session', 'no session id: cannot follow the session model route', 502)
    const list = commitServices.sessions.list()
    const session = list.filter((row) => String(row.id) === id)[0]
    if (session === undefined) throw new PanelError('no-session', 'unknown session "' + id + '"', 502)
    let header = null
    try { header = session.requestHeader() } catch (error) { header = null; void error }
    const config = header === null || header === undefined || header.config === undefined || header.config === null ? {} : header.config
    if (typeof config.provider !== 'string' || typeof config.model !== 'string') {
      /* Issue #19: 'no-route' is the failure every blank session hit. The
         served fallback below keeps the button useful on a brand-new session;
         the panel's model picker (this release) is the user's visible way to
         steer it, and it drives the SAME session route once a model is picked. */
      const fallback = await fallbackRouteOf()
      if (fallback !== null) return { provider: fallback.provider, model: fallback.model, source: 'fallback' }
      throw new PanelError('no-models', 'no model route and no served models to fall back to; pick a model in the session first', 502)
    }
    return { provider: config.provider, model: config.model, source: 'session' }
  }
  const slash = wanted.indexOf('/')
  if (slash <= 0 || slash === wanted.length - 1 || wanted.indexOf('/', slash + 1) >= 0) {
    throw badRequest('model must look like "provider/model"')
  }
  const provider = wanted.slice(0, slash)
  const model = wanted.slice(slash + 1)
  const known = commitServices.llm.listProviders().map((row) => row.id)
  if (known.indexOf(provider) < 0) {
    throw new PanelError('unknown-provider', 'unknown provider "' + provider + '"; this host serves: ' + known.join(', '))
  }
  /* The catalog is advisory (routing accepts unlisted ids), so an empty catalog
     cannot prove a model wrong — only a non-empty one without this id can. */
  const models = await commitServices.llm.listModels(provider)
  if (models.length > 0 && !models.some((row) => row.id === model)) {
    throw new PanelError('unknown-model', 'unknown model "' + model + '" for ' + provider + '; try: ' + models.map((row) => row.id).slice(0, 8).join(', '))
  }
  return { provider: provider, model: model, source: 'setting' }
}

/** The unset reasoning default: 'off' when this route offers it, '' otherwise.
    Failures stay silent on purpose — this is a preference, not a contract: an
    unreachable capability lookup must not turn a working model call into an
    error; it just leaves the effort to the adapter's own default. */
async function quietOffEffortOf(route) {
  try {
    const llm = commitServices.llm
    if (typeof llm.resolveModelInfo !== 'function') return ''
    const info = await llm.resolveModelInfo(route.provider, route.model)
    const reasoning = info !== null && typeof info === 'object' && info.reasoning !== null && typeof info.reasoning === 'object' ? info.reasoning : null
    const efforts = reasoning !== null && Array.isArray(reasoning.efforts) ? reasoning.efforts : []
    return efforts.some((row) => row !== null && typeof row === 'object' && row.id === 'off') ? 'off' : ''
  } catch (error) {
    void error
    return ''
  }
}

/** The settings card's model picker: every provider route this host serves and
    the models each one lists. The catalog is advisory (routing accepts
    unlisted ids, see commitRouteOf), so a stored hand-typed value stays valid
    even when it is not in this list. */
async function commitModels() {
  if (commitServices === null) {
    throw new PanelError('no-host-service', 'this host does not serve llm + sessions, so there is no model catalog here', 501)
  }
  const providers = []
  for (const row of commitServices.llm.listProviders()) {
    /* One provider's discovery failing must not hide the others: its entry
       ships with an empty model list and the picker still works. */
    let models = []
    try { models = await commitServices.llm.listModels(row.id) } catch (error) { models = []; void error }
    providers.push({
      id: row.id,
      name: typeof row.name === 'string' && row.name !== '' ? row.name : row.id,
      models: models
        .filter((model) => model !== null && typeof model === 'object' && typeof model.id === 'string' && model.id !== '')
        .map((model) => ({ id: model.id, name: typeof model.name === 'string' && model.name !== '' ? model.name : model.id })),
    })
  }
  return { providers: providers }
}

/** The settings card's reasoning picker: the efforts one exact provider/model
    route accepts. An unreachable capability lookup answers with an EMPTY list
    (the browser falls back to its text field) instead of an error — the picker
    is a convenience, not a gate. */
async function commitEfforts(payload) {
  if (commitServices === null) {
    throw new PanelError('no-host-service', 'this host does not serve llm + sessions, so there are no reasoning efforts here', 501)
  }
  const wanted = typeof payload.model === 'string' ? payload.model.trim() : ''
  const slash = wanted.indexOf('/')
  if (slash <= 0 || slash === wanted.length - 1 || wanted.indexOf('/', slash + 1) >= 0) {
    throw badRequest('model must look like "provider/model"')
  }
  const provider = wanted.slice(0, slash)
  const model = wanted.slice(slash + 1)
  const known = commitServices.llm.listProviders().map((row) => row.id)
  if (known.indexOf(provider) < 0) {
    throw new PanelError('unknown-provider', 'unknown provider "' + provider + '"; this host serves: ' + known.join(', '))
  }
  if (typeof commitServices.llm.resolveModelInfo !== 'function') {
    return { provider: provider, model: model, efforts: [], defaultEffort: null }
  }
  try {
    const info = await commitServices.llm.resolveModelInfo(provider, model)
    const reasoning = info !== null && typeof info === 'object' && info.reasoning !== null && typeof info.reasoning === 'object' ? info.reasoning : null
    const efforts = reasoning !== null && Array.isArray(reasoning.efforts) ? reasoning.efforts : []
    return {
      provider: provider,
      model: model,
      efforts: efforts
        .filter((row) => row !== null && typeof row === 'object' && typeof row.id === 'string' && row.id !== '')
        .map((row) => ({ id: row.id, name: typeof row.name === 'string' && row.name !== '' ? row.name : row.id })),
      defaultEffort: reasoning !== null && typeof reasoning.defaultEffort === 'string' ? reasoning.defaultEffort : null,
    }
  } catch (error) {
    void error
    return { provider: provider, model: model, efforts: [], defaultEffort: null }
  }
}

async function commitMessage(payload) {
  if (commitServices === null) {
    throw new PanelError('no-host-service', 'this host does not serve llm + sessions, so the message cannot be written here', 501)
  }
  /* The single-flight window opens BEFORE the first await and covers the route
     lookup, the git reads and the model call. Claiming it only around the stream
     let four simultaneous clicks all pass the check and spend four model calls
     (measured: 4x200 on one click burst), which is four times the user's quota. */
  if (commitBusy) throw new PanelError('busy', 'a commit message is already being written', 409)
  commitBusy = true
  try {
    const cwd = cwdOf(payload)
    /* The picked repository travels as `repoRoot`, and every other git call
       threads it through `repoRootOf`. Resolving the root from `cwd` alone made
       this the one route that answered not-a-repo in a workspace whose own root
       is not a repository — a workspace holding several sibling repos, which is
       exactly what the repo picker exists for. */
    const repoRoot = await repoRootOf(cwd, payload)
    const scope = { cwd: cwd, repoRoot: repoRoot }
    const route = await commitRouteOf(payload)
    const sums = await summary(scope)
    const stagedResult = sums.changes.staged.length > 0 ? await diff(Object.assign({}, scope, { staged: true })) : { patch: '', truncated: false }
    const unstagedResult = await diff(scope)
    /* 未跟踪文件不在普通 git diff 里，模型此前完全看不到新建文件的内容。
       复用 read.js:286 的 diff({ untracked: true, path })（--no-index /dev/null
       <file>，内部已有相对路径校验与仓库内围栏），串行、有上限、单文件失败
       静默跳过——这是补充信息，不能让一个怪文件把整次生成变成错误。 */
    let untrackedPatch = ''
    let upstreamTruncated = false
    const untracked = Array.isArray(sums.changes.untracked) ? sums.changes.untracked : []
    for (const entry of untracked.slice(0, COMMIT_MAX_FILES)) {
      if (entry === null || typeof entry !== 'object' || typeof entry.path !== 'string' || entry.path === '') continue
      if (commitSkipOf(entry.path)) continue
      try {
        const result = await diff(Object.assign({}, scope, { untracked: true, path: entry.path }))
        if (result.truncated === true) upstreamTruncated = true
        untrackedPatch += (untrackedPatch === '' ? '' : '\n') + result.patch
      } catch (error) { void error }
    }
    /* diff() 早已返回 truncated（read.js:330-331），此前只取 .patch 丢弃了它。
        合并两路透传给 commitInputOf，客户端才能如实说「上游 diff 被截断」。 */
    const input = commitInputOf(stagedResult.patch, unstagedResult.patch,
      stagedResult.truncated === true || unstagedResult.truncated === true || upstreamTruncated, untrackedPatch)
    if (input.files.length === 0) {
      if (input.dropped > 0) {
        throw new PanelError('only-ignored-changes', 'the only changes are lock files or binary files, which are not sent to the model; stage a source change first')
      }
      throw badRequest('nothing to describe: stage or edit something first')
    }
    const asked = typeof payload.prompt === 'string' ? payload.prompt : ''
    const prompt = asked.slice(0, COMMIT_MAX_PROMPT_CHARS)
    const reasoning = typeof payload.reasoningEffort === 'string' ? payload.reasoningEffort.trim() : ''
    const spoken = commitMessagesOf(input, prompt, commitOverviewOf(sums))
    const options = {
      provider: route.provider,
      model: route.model,
      system: spoken.system,
      messages: [{ role: 'user', content: [{ type: 'text', text: spoken.user }] }],
      temperature: 0.2,
    }
    /* No maxTokens on purpose: omitted, the runtime materializes the selected
       model's own configured output cap (resolveModelInfo().defaultMaxTokens) —
       exactly what a session call gets. The hardcoded 512 here was half of
       issue #7: with thinking enabled, max_tokens is the budget for reasoning
       AND message together, so 512 died inside the reasoning phase before one
       word of the message existed. */
    /* The other half of issue #7: an UNSET effort is not a neutral "model
       default" — the DeepSeek adapter resolves "unspecified" to reasoning ON at
       "high". A commit message is a formatting task, so the unset default now
       asks for "off" whenever the route offers it. The id is read from the
       route's own efforts table (resolveModelInfo), never assumed: the runtime
       rejects an effort the route does not list, so a blind 'off' would trade
       one loud failure for another. The user's explicit choice always wins. */
    const effectiveReasoning = reasoning !== '' ? reasoning : await quietOffEffortOf(route)
    if (effectiveReasoning !== '') options.reasoningEffort = effectiveReasoning
    if (typeof payload.sessionId === 'string' && payload.sessionId !== '') options.sessionId = payload.sessionId
    const started = Date.now()
    const collected = await collectCommitStream(commitServices.llm.stream(options))
    /* An adapter failure is a terminal finish, not a throw: a missing check here
       would turn "the call failed" into "the model said nothing" (假成功). */
    const finish = collected.finish
    if (finish === null || finish === undefined) {
      throw routeError(route, 'llm-no-finish', 'the model stream ended without a finish reason; treat the result as unknown, not as success')
    }
    if (finish.kind === 'error') throw routeError(route, 'llm-error', failureTextOf(finish.failure))
    if (finish.kind === 'aborted') throw routeError(route, 'llm-aborted', 'the call was aborted: ' + failureTextOf(finish.failure))
    /* max-tokens 且已有文本 = 输出被长度上限截成半截：不当成功、也不当硬
       错误，返回 partial 让客户端明确标注「半截结果」（用户可重写）。 */
    const partial = finish.kind === 'max-tokens' && collected.text.trim() !== ''
    if (finish.kind !== 'stop' && partial === false) {
      /* The max-tokens + no-text + reasoning-delta shape is the exact signature
         of issue #7: the budget (reasoning included) ran out mid-thought. Say
         what happened and what to do, instead of a bare finish kind. */
      if (finish.kind === 'max-tokens' && collected.text.trim() === '' && collected.sawReasoning === true) {
        throw routeError(route, 'llm-unfinished', 'the model stopped with "max-tokens" before writing the message: its reasoning spent the whole output budget; lower the reasoning effort in the plugin settings or pick a lighter model')
      }
      throw routeError(route, 'llm-unfinished', 'the model stopped with "' + String(finish.kind) + '"; the message may be incomplete')
    }
    const message = cleanupCommitMessage(collected.text, partial)
    if (message === '') throw routeError(route, 'empty-output', 'the model returned no text')
    return {
      message: message,
      provider: route.provider,
      model: route.model,
      routeSource: route.source,
      reasoningEffort: effectiveReasoning === '' ? null : effectiveReasoning,
      elapsedMs: Date.now() - started,
      partial: partial,
      finishKind: finish === null || finish === undefined ? null : String(finish.kind),
      input: {
        files: input.files.length, bytes: input.bytes, dropped: input.dropped, truncated: input.truncated,
        upstreamTruncated: input.upstreamTruncated, omittedFiles: input.omittedFiles,
      },
      promptTruncated: asked.length > COMMIT_MAX_PROMPT_CHARS,
    }
  } finally {
    commitBusy = false
  }
}

export function setCommitServices(services) {

  commitServices = services

}

export { commitMessage, commitModels, commitEfforts }
