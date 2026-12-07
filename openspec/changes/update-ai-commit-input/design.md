# 技术决策

> 本文件是 l2 的 `record_spec(kind: 'design')` 产物，须自足可判断；完整方案草稿（含现状梳理、21 项核对、符号确证表、安全不变式与回退路径）在 `docs/plans/2026-12-07-ai-commit-input-design.md`，`.dsh/design/<task-id>.md` 是指向它的摘要。行号仅作定位提示（实现后已整体偏移）。

需求编号：req/1「梳理现在提交给 AI 的信息包括哪些、内容过多还是不够、有哪些点可以优化；现在生成的提交信息不少时候都是英文，要求生成中文的提交信息」、req/2「去掉『AI 写提交信息』旁边的『会消耗你的额度』」。对齐结论：req/1 前半是分析题（交付梳理结论），后半是明确改动；用户选择题确认「语言+输入信息一起落地」，排除「再做输入聚焦」；不动预算常量、模型路由、不跨客户端传新字段。歧义解释：「生成中文」采用「无论界面语言一律简体中文」，排除「跟随界面语言」「中文含繁體中文」「只在中文界面强化」；自定义 prompt 显式指定语言时可覆盖基线。

**需求 → 决策落点（检查项 1、5）**：req/1 前半「包括哪些 / 过多还是不够 / 可优化点」→ `docs/plans/2026-12-07-ai-commit-input-design.md` 的 §1.1 采集链路、§1.2 发给模型的消息（system 6 条 / user 组成 / 调用参数）、§1.3 四条「不够」+ 三条「过多」+ 优化点清单，以及 `### D4` 的交付形态；req/1 后半「生成中文提交信息」→ `### D1`（`src/host/commit-message.js` 删 `commitLanguageOf`、改写 `commitMessagesOf`、`src/client.js` 的 `aiRun` 删 `locale` 字段）；对齐结论「输入信息增强」→ `### D2`（`commitInputOf` 第 4 参数、新增 `commitOverviewOf` / `commitSkipOf` / `COMMIT_SECTIONS`、`commitMessage` 复用 `diff`）；req/2 → `### D3`（`src/client.js` 三处 JSX、21 门词典键、2 条 CSS）。验收判据与命令见本文末尾「验证与影响面」及 `tasks.md` 的 9 条清单。

**反向追溯（检查项 4）**：`### D1` ← req/1 后半 + 用户选项「语言」+ 歧义解释表；`### D2` ← req/1「不够」的四条结论 + 用户选项「输入信息一起落地」；`### D3` ← req/2；`### D4` ← req/1「有哪些点可以优化」+ 用户选项的排除项 + AGENTS.md 不变量 4/5/16。四个决策都能追回需求或已知约束，无无来源决策。

### D1 简体中文硬基线，不再跟随界面语言

**选了什么**：删 `commitLanguageOf()` 白名单与 `locale` 传递链——`src/client.js` 的 `aiRun` 里 `locale: activeLocaleOf(props.ctx)` 一行、宿主 `commitMessagesOf(input, prompt, locale)` 的第三参数、`commitMessage` 的 `payload.locale`。`commitMessagesOf(input, userPrompt, overview)` 的 system 直接写成中文硬基线 7 条：`你写 git 提交信息。` / `只输出提交信息本身：不要解释、不要代码围栏、不要引号、不要前后缀。` / `首行是简洁的主题，不超过 72 个字符，句尾不加句号。` / `需要时空一行再写简短正文，说明改了什么、为什么改。` / `只描述 diff 里能看到的改动，不要编造文件、功能或工单号。` / `提交信息的主题与正文一律用简体中文；技术标识符（文件名、函数名、命令等）保留原文。` / `只有当用户附加要求里明确指定了另一种语言时才按它写。` user 骨架也全部中文化（引导句、分区标题、概览标题）。自定义 prompt 仍是 user 末尾的 style-only 附加（「附加要求（仅风格与语言；上述规则仍然适用）：」），由 system 第 7 条开窄口。参数级 `temperature: 0.2`、无 `maxTokens`、`quietOffEffortOf`、`sessionId` 一字不改。`activeLocaleOf()`（`src/client.js`）仍被 `dictionaryOf` / `translatorOf` 与另一处语言相关格式化使用，故只删 `aiRun` 里的一个字段，不删该函数。

**为什么**：用户要求「生成中文的提交信息」，不是「中文界面生成中文」。上一轮（v0.37.9 / `fadcd0f`）把语言绑到界面语言，白名单外回退 `English`、`zh-Hant` 归繁體中文，加上 5 条英文 system 规则与英文 user 引导，约束强度不足以压过 diff 里的英文标识符。

**被否决的备选**：①保留白名单、只把默认值改成 `简体中文`（中文界面之外仍可能落到其它语言、system 仍英文骨架）；②保留英文 system，在 user 末尾追加「请用中文回复」（v0.37.9 的弱化版，且与自定义 prompt 追加位置冲突）；③生成后英译中后处理（第二次模型调用、额度翻倍、技术标识符被误译）。

**影响面**：`src/client.js` 的 `aiRun` payload 少一字段；`src/host/commit-message.js` 删 `commitLanguageOf`、改写 `commitMessagesOf` 签名与 system/user 骨架、`commitMessage` 改两参调用。`commitRouteOf` / `quietOffEffortOf` / 六种失败码 / `commitBusy` / `partial` / `cleanupCommitMessage` 不变。`tests/smoke.mjs` 的 `1473-1474`（`/commit messages/`、`/ONLY/`）、`2959-2962`（locale 链四断言）、`2977`（`commitInputOf` 三参签名）、`3052`（locale 可选性）与 `tests/api.test.mjs:1127`（`/commit messages/`）失效，须诚实更新为中文基线等价断言；`1420` 的 `new Function` 切片返回列表补新纯函数。`src/host/config.js` 的 `commitPrompt` 字段与设置卡不变。历史归档 `openspec/changes/update-commit-ai-pending-composer/specs/ai-commit-language/spec.md` 的语义被取代但不改文件（`openspec validate` 只校验格式），取代关系记在 §0.3 / §5.4 与 CHANGELOG。

### D2 输入信息增强：变更概览 + 分区标注 + 未跟踪文件

**选了什么**（全部在 `src/host/commit-message.js`；`read.js` / `git.js` / `core.js` 零改动）：

1. `commitInputOf(stagedPatch, unstagedPatch, upstreamTruncated, untrackedPatch)` 增第 4 个可选参数，三路 patch 组织成 section 列表，`files` 每个条目带 `section`（`'staged'` / `'unstaged'` / `'untracked'`），由 `COMMIT_SECTIONS` 定义顺序与标题：「## 已暂存的变更（本次提交的内容）」/「## 未暂存的变更（仅供参考，不要写进提交信息）」/「## 新增的未跟踪文件（本次未暂存，仅供了解新增了什么）」。`commitMessagesOf` 按 section 分组渲染标题 + 该段 diff；`section` 缺省按 `staged` 处理（旧切片调用方兼容）。预算仍是跨 section 的全局口径，超预算摘要 / 极短标记 / omitted-list 逻辑不变；staged + unstaged 顺序不变，untracked 追加在最后，故既有三参调用结果不变。
2. 新增纯函数 `commitOverviewOf(sums)`：从已有 `summary()` 结果生成 `# 变更概览` 段——分支名、四组（staged / unstaged / untracked / conflicted）计数与每文件一行 `[状态字母] 路径 (+N -M)`，放在 user 消息最前面。条目形状来自 `src/host/git.js` 的 `decorate()`：`{ path, origPath, index, worktree, additions, deletions, binary }`。参数级：`COMMIT_OVERVIEW_LINES = 200` 每组上限、`COMMIT_OVERVIEW_PATH_CHARS = 300`、路径清洗 `\r\n\u0000`；理由是把用户可控的路径当作 DATA 塞进结构化标题时防换行注入与消息膨胀。
3. 未跟踪文件补丁：`commitMessage()` 对 `sums.changes.untracked` 的前 `COMMIT_MAX_FILES` 个条目串行调 `diff(Object.assign({}, scope, { untracked: true, path: entry.path }))`，复用 `src/host/read.js:286-317` 的既有 `git diff --no-index -- /dev/null <file>` 路径（已含 `requireRelativePath` 与「不得越出仓库」围栏、header 重写、400KB 截断），拼成 `untrackedPatch`。二进制 / lock 由新增纯函数 `commitSkipOf(name)` 统一跳过（从既有 `COMMIT_BINARY` 与 lock 正则抽出，判定口径一字不变）。单文件失败静默跳过（`untrackedStatOf` 同款 `catch (error) { void error }`），`result.truncated` 并入 `upstreamTruncated`。「nothing to describe」与「only-ignored-changes」判定沿用原口径。
4. 响应顶层 `input` 字段集合不变（`files / bytes / dropped / truncated / upstreamTruncated / omittedFiles`）；客户端三态提示 `aiNoticeRow` 不变。

**为什么**：三处「不够」都能用现有只读数据补齐，不需要新 git 调用形态、不需要客户端新字段、不动 `summary()` / `diff()` 实现，符合用户选项的排除项。分区标注同时缓解「过多」里的重复 diff 语义问题——模型至少知道哪段才是本次提交。

**代价与性能**：`summary()` 内部的 `untrackedStatOf` 已逐个跑过一次 `--no-index --numstat`，本轮再跑一次同类 spawn（上限 60 个、串行、`commitBusy` 单飞覆盖、每个 `diff()` 自带 400KB 截断）。不引入并发或缓存，避免一次并发 60 个 git spawn 打满宿主；`diagnostics` 只读旁路仍只记 `args[0]` / cwd / startedAt，不存完整 argv。慢加载风险列为遗留，不在本轮解决。

**被否决的备选**：①改 `read.js` 的 `diff()` 让普通 `git diff` 包含 untracked（30+ 处共用只读方法，`--no-index` 单文件路径已存在）；②只拼 `git status` 路径清单不取新建文件内容（仍猜不到新增文件里写了什么）；③让客户端传 `pendingPaths` 收窄 diff（用户选项明确排除、需新增跨半字段）；④提高 `COMMIT_*` 预算（用户选项明确不动，且 §1.3 判定信息偏多）。

**影响面**：`src/host/commit-message.js` 一个文件；`tests/smoke.mjs` 补切片导出与 section / 概览 / skip 断言；`tests/api.test.mjs` 新增真仓库集成用例；`src/client.js` 零改动（响应顶层字段集合不变）；`http.js` 方法表与 `isTrusted` 信任围栏不变；预算常量、`COMMIT_MAX_PROMPT_CHARS`、失败码、路由、`commitBusy` 不变。

### D3 去掉额度提示

**选了什么**：`src/client.js` 删三处 JSX——compact 分支 AI 按钮的 `title: t('changes.aiQuota')`、compact 末尾整行 `E('span', { className: 'dig-commit-ai-hint dig-commit-ai-hint-block' }, t('changes.aiQuota'))`、非 compact 的 `E('span', { className: 'dig-commit-ai-hint' }, t('changes.aiQuota'))`；删 21 门词典（ZH / EN / 19 门 `LOCALES`）的 `changes.aiQuota` 键；删两条孤儿 CSS（`.dig-commit-ai-hint`、`.dig-commit-ai-hint-block`）。`.dig-commit-ai` 容器、`-note`、`-follow`、compact note CSS 保留。

**为什么**：用户明确说「使用的用户知道自己的行为以及结果，不用刻意提醒」。键留在词典里会让 `tests/smoke.mjs:962-992` 的 21 门键集相等性断言继续要求同步维护一个不再渲染的字符串。

**被否决的备选**：①只删渲染、保留词典键与 CSS（与 v0.36.0 删 `settings.diff.inline` / `inlineHint` 的既有做法不一致）；②只删中文词典、其它 20 门留着（直接破坏键集相等性断言）；③改成 tooltip 保留（换位置仍是刻意提醒，用户要「去掉」）。

**影响面**：`src/client.js` 三处 JSX + 21 处词典键 + 2 条 CSS；`tests/smoke.mjs` 新增清零断言；历史文档（CHANGELOG、旧设计文档、旧 OpenSpec change）里出现 `changes.aiQuota` 是历史事实，保留不动。两种布局的其余元素（AI 按钮、模型选择器、撤销链接、提示行、提交按钮）一字不改。

### D4 优化点的取舍边界与交付形态

**选了什么**：req/1 前半的三个分析题以 §1 梳理 + 首轮回复作为交付物；§1.3 的优化点分三类处置：①落地（中文硬基线 D1、输入信息增强 D2）；②列为结论但不落地（改预算常量、收窄 diff 到待提交区、上下文行数控制、输出重试、词级 diff）；③明确不做（§4 清单）。req/2 由 D3 落地。

**为什么**：用户选择题把范围框在「语言+输入信息一起落地」，明确「不动预算常量与模型路由、不跨客户端传新字段」；把分析结论与代码改动分开，避免把「梳理」误读成「重构整个 AI 提交链路」。

**被否决的备选**：把 §1.3 所有优化点排进本轮实现（违反用户选项，且把范围撑成跨宿主迁移）。

**影响面**：无代码影响；决定 §3 验证范围、§4「不做」清单与 CHANGELOG 里「本轮做了什么 / 只作为结论给了什么」的写法。

**决策冲突消解**

- D1 与 D2 同改 `commitMessagesOf` 签名：统一为 `commitMessagesOf(input, userPrompt, overview)`，第三参数是概览文本（必需、由 `commitOverviewOf(sums)` 生成），与 locale 无关；D1 的「删 locale 链」仍成立。`overview` 缺省按空串处理，不渲染概览段，保证 smoke 两参切片调用与 api.test 既有用例不必改签名。以本条为准。
- D2 新增 `files[].section` 与「响应顶层字段集合不变」不冲突：`section` 是内部渲染用的条目字段。
- D2 的 `commitSkipOf` 与既有 `COMMIT_BINARY` / lock 正则：抽成纯函数但判定口径一字不变，smoke 的 `dropped` 计数断言必须保持 `2`。

**影响面与不变式汇总**

安全与既有约定：`isTrusted(req)` 两条信任围栏（`src/host/http.js:156`/`:205`）、`WRITE_METHODS` / `withRepoLock`（`commit-message` 仍是只读、不排队）、git 调用一律 argv 数组且用户输入过 `requireAbsolute` / `requireRef` / `requireRelativePath`（`src/host/core.js:90`）、`repoRootOf` 的 `requireAbsolute(payload.repoRoot)`（`src/host/git.js:196`）、自定义 prompt 是 DATA 不进 system、`diagnostics` 不存完整 argv、破坏性操作 `confirm: true` 与撤回句柄（本轮无写操作）、`t` 必须是函数且 21 门逐门一致、客户端只 require 基线 `react` / 宿主只 import `node:` 与相对模块、hooks 依赖数组渲染期求值——全部保持。符号逐个确证见草稿 §6 的实现后复核表（含 `grep -n` 行号与「本轮新增且现已存在」标注）；无「假设能力已具备但实际没有」的项，D2 依赖的 `diff({untracked:true,path})` 是 `src/host/read.js:286-317` 既有能力。

**验证与影响面（检查项 6、12、14）**：`node --check src/client.js` + `node --check src/host/*.js`；`node tests/smoke.mjs`（94/0）；`npm test`（187 通过 1 既有基线失败，`git archive HEAD` 复跑确认）；`node scripts/ssr-check.mjs` 四座位（本机 default profile 无可解析 `react`，脚本按设计跳过，需用临时 `DSH_HOME` + `profiles/web/node_modules/.ignored/react@18.3.1` 真跑）；`openspec validate --changes --strict --json`（4 个 change 全 valid，用 `/usr/local/bin/openspec`，`npx` 因 `~/.npm` root-owned 缓存报 `EPERM`）；`git diff --check`。`openspec/changes/update-ai-commit-input/tasks.md` 是权威清单（9 条，每条带 `(covers:)` 锚点与可观察验收条款），`proposal.md` 的 Impact 列出影响面。

**明确不做与易误判范围（检查项 16、17）**：改 `COMMIT_*` 预算常量、把 diff 收窄到待提交区 / 加跨客户端字段、改 `read.js` / `git.js` / `core.js`、加 `maxTokens` / 改 `temperature` / 改 `quietOffEffortOf` / 改六种失败码、加新 UI 文案键 / 改设置卡 / 改 `src/host/config.js` 的 Config 字段、改历史归档 change 文件、替用户重启 `dsh web`、发版——逐条理由见草稿 §4.1。易被当作范围但不做：历史文档里的 `changes.aiQuota` 字样、`settings.commit.promptHint` 示例文案、`changes.aiNotice*` 三态提示、`ModelRoutePicker` / `aiFollowSession` / `commitModels` / `commitEfforts`、`activeLocaleOf()` 本体、`commitBusy` / `diagnostics` / `isTrusted`、输出侧 `collectCommitStream` / `cleanupCommitMessage` / `partial`（草稿 §4.2）。新增 `openspec/changes/update-ai-commit-input/` 是 l2 交付纪律产物，不是需求范围扩张。

**最坏后果与影响范围（检查项 18）**：`commitMessagesOf` 中文骨架写错或 `commitOverviewOf` 形状不符 → user 消息为空 / 结构错乱，按钮返回 `empty-output`；`commitInputOf` 第 4 参数处理不当 → 三路预算口径被破坏、超预算文件静默消失；未跟踪 diff 越出仓库 → 读到仓库外文件内容。仅影响「AI 写提交信息」一次按钮的 `commit-message` 路由（`src/host/http.js:37`），不写仓库、不改 `index` / `Config` / localStorage、不动其余方法；`commitBusy` 保证同一时刻一次调用。

**回退路径（检查项 19）**：全部是源码文本与测试断言，`git revert` 单个提交即可完整回退，无数据格式迁移、无持久化 schema 变更、无外部接口字段增删（请求只少一个可选 `locale`，响应顶层 `input` 字段集合不变）。**唯一外部可见语义变更**：生成语言从「跟随界面语言（白名单外 English）」变为「一律简体中文」，`locale` 不再被宿主消费；这正是 req/1 要求，处置为 `CHANGELOG.md` 标注 + 保留 `commitPrompt` 窄口（用户可显式写「write in English」）+ `proposal.md` 与草稿 §5.4 写明与历史归档 `ai-commit-language/spec.md` 的语义取代关系。D1 与 D2 同改 `commitMessagesOf`，回退按提交粒度整体回退；D3 是独立客户端改动，可单独回退。

**已知遗留风险（检查项 21）**：①未跟踪 diff 与 `summary()` 内部的 `untrackedStatOf` 各跑一次 `--no-index`，最多 60 次串行 spawn 落在单飞窗口内，大仓库首次生成可能变慢——本轮不引入并发/缓存，若实测慢再复用 `--numstat` 结果或做有上限的并发；②中文 system 显著降低英文输出概率但模型行为不是硬保证，不做二次调用 / 后处理翻译（耗双倍额度、与 req/2 精神相悖），用户可用 `commitPrompt` 强调；③64KB / 60 文件与两路 400KB 上限不变，超大改动仍有 `omittedFiles` 与 `aiNoticeRow` 三态提示，本轮不修。
