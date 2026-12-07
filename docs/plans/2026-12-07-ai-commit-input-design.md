# AI 写提交信息：输入梳理与中文硬基线（2026-12-07）

> 本文件是本轮完整方案草稿；`.dsh/design/task-6b4b408a-2885-4177-9da8-07f7279066f7.md` 是指向这里的摘要。
>
> **实现后状态修订（2026-12-07 复核）**：交付纪律在 `implemented` 阶段按工作量把任务抬到 l2，故新增了 `openspec/changes/update-ai-commit-input/` 的 `proposal.md` / `design.md` / `tasks.md` / `specs/ai-commit-input/spec.md`。这是**交付纪律要求的产物**，不是需求范围扩张；本文件的决策与落点不变，§3 / §4.1 / §4.2 / §5.4 / §6 已按此事实改写。`openspec/changes/update-ai-commit-input/design.md` 是 `record_spec(kind:'design')` 的第二份设计文档，与本文件同为核对对象；两者冲突时以本文件的完整论证为准、以两份共有的 `### D1`–`### D4` 编号为准。

## 0. 需求、解释与落点对照

### 0.1 原始需求（任务 objective 逐条）

| 编号 | 内容 |
|---|---|
| req/1 | 「变更」下面「AI 写提交信息」功能梳理：现在提交给 AI 的信息包括哪些？内容是过多还是不够？有哪些点可以优化？另外现在生成的提交信息不少时候都是英文，要求生成中文的提交信息 |
| req/2 | 去掉「AI 写提交信息」旁边的「会消耗你的额度」，使用的用户知道自己的行为以及结果，不用刻意提醒 |

### 0.2 对齐后的需求（分析阶段 + 用户澄清）

- req/1 前半是**分析题**（梳理 + 判断过多/不够 + 给优化点），交付物是结论本身，不必然改代码；后半是**明确改动要求**（生成中文提交信息）。
- req/2 是明确改动要求。
- 用户选择题确认范围：**「语言+输入信息一起落地（推荐）」**。即本轮落地：①简体中文硬基线（所有界面语言都生成简体中文）；②补上新建文件、变更文件清单/状态、staged 与未暂存的分区标注；③去掉额度提示。**不动**预算常量、模型路由、不跨客户端传新字段（不把 diff 收窄到待提交区）。
- 对齐记录见 `.dsh/analysis/task-6b4b408a-2885-4177-9da8-07f7279066f7.md`。

### 0.3 需求歧义、矛盾与采用的解释（检查项 3）

| 歧义点 | 采用的解释 | 被排除的解释 | 理由 |
|---|---|---|---|
| 「生成中文的提交信息」 | 无论界面语言是什么，一律生成**简体中文**提交信息；技术标识符保留原文 | ①跟随界面语言、中文界面才要中文；②中文含繁體中文；③只在中文界面强化、其它语言不管 | ①正是 v0.37.9 已实现却仍「不少时候是英文」的做法，用户这次反馈说明它不够；②用户原话「中文」与仓库主语言一致，且 `zh-Hant` 归繁体正是旧白名单导致非简体的路径之一；③界面语言的偶发切换不该改变生成物的语言 |
| 「可优化点」是否都要落地 | 只落地用户选项框定的两项（中文硬基线、输入信息增强），其余优化点**列为结论但不改代码** | 把 §1.3 的所有「过多 / 不够」都实现（改预算、收窄 diff 到待提交区、加词级 diff 等） | 用户选项明确排除了「再做输入聚焦」；预算常量与跨客户端字段也在选项描述里写明不动 |
| 「内容是过多还是不够」 | 按「对生成一句话 subject + 短 body 的任务是否有用」判定，逐条给证据 | 按 token 成本单维度判定 | 用户问的是信息充分性，不是成本；`changes.aiQuota` 提示的移除也表明成本提醒不是本轮关注点 |
| 自定义 prompt 与中文硬基线冲突时谁赢 | 用户**显式指定语言**时按用户写的语言；未指定则简体中文 | ①无条件中文（忽略用户 prompt）；②用户 prompt 一律可任意覆盖 | 设置卡「补充提示词」是用户主动表达风格的地方，且既有 design.md 的 a/5 约定「自定义 prompt 仍是 style only、优先级不变」；但「style only」不能反过来把语言基线废掉，故只在明确指定语言时开一个窄口 |

### 0.4 需求 → 落点（检查项 1、5）

| 需求 / 对齐结论 | 具体落点 |
|---|---|
| req/1 前半：提交给 AI 的信息包括哪些 | §1.1 采集链路、§1.2 发给模型的消息（逐条列出 system 6 条、user 组成、调用参数）；首轮回复已向用户交付这份梳理 |
| req/1 前半：过多还是不够 | §1.3「不够」4 条 + 「过多」3 条 + 「已经做得好、本轮不动」 |
| req/1 前半：有哪些点可以优化 | §1.3 与 §2 的 `### D4`（哪些落地、哪些只作结论） |
| req/1 后半：生成中文提交信息 | `### D1`（`src/host/commit-message.js` 的 `commitMessagesOf` / `commitLanguageOf` 删除、`src/client.js` 的 `aiRun` 少一字段） |
| 对齐结论「输入信息增强」 | `### D2`（`src/host/commit-message.js` 的 `commitInputOf` 第 4 参数、新增 `commitOverviewOf` / `commitSkipOf`、`commitMessage` 调用 `diff`） |
| req/2：去掉额度提示 | `### D3`（`src/client.js` 三处 JSX、21 门词典键、2 条 CSS） |
| 验证与验收判据 | §3、§6 |

### 0.5 反向追溯：决策 → 需求 / 已知约束（检查项 4）

| 决策 | 来源 |
|---|---|
| `### D1` | req/1 后半 + 用户选项「语言」+ §0.3 的解释表 |
| `### D2` | req/1「不够」的四条结论 + 用户选项「输入信息一起落地」 |
| `### D3` | req/2 |
| `### D4` | req/1「有哪些点可以优化」+ §0.2 用户选项的排除项 + AGENTS.md 不变量 4/5/16 |
| §3 验证 | 对齐记录「完成判据」+ AGENTS.md「变更记录纪律」/ 两道自检纪律 |
| §5 安全不变式 | AGENTS.md 不变量 3 / 4 / 5 / 15 / 16 / 21 |

## 1. 现状梳理（req/1 前半的交付物，不是设计决策）

### 1.1 采集链路（源码证据）

`src/host/commit-message.js` 的 `commitMessage()`：

- `cwdOf(payload)` + `repoRootOf(cwd, payload)` 定仓库；
- `commitRouteOf(payload)` 决定模型路由（跟随会话 / 设置卡固定 / 兜底首个可用模型）；
- `summary(scope)` —— **只用来判断 `changes.staged.length > 0`**，其余字段全部丢弃。注意：`summary()` 自身（`src/host/read.js:22-86`）在 `payload.stats !== false` 时还会跑 `numstatOf` 两次与 `untrackedStatOf`（`src/host/git.js:331-352`，逐个 `git diff --no-index --numstat`）；本轮不改这条既有链路；
- `diff({ ...scope, staged: true })`（有 staged 时）+ `diff(scope)`，两次都是 `git -U3`（`src/host/read.js:278-332`），各上限 `MAX_DIFF_CHARS = 400 * 1024`（`src/host/git.js:64`），返回 `{ patch, truncated }`；
- `commitInputOf(stagedPatch, unstagedPatch, upstreamTruncated)` 按 `^diff --git ` 切文件，跳过二进制扩展名（`COMMIT_BINARY`）与 lock 文件，预算 `COMMIT_TOTAL_BYTES = 64 * 1024` / `COMMIT_FILE_BYTES = 8192` / `COMMIT_FILE_LINES = 200` / `COMMIT_MAX_FILES = 60`；超预算文件留 `COMMIT_SUMMARY_LINES = 12` 行摘要或极短标记，记 `omittedFiles`；
- 响应 `input` 回传 `files / bytes / dropped / truncated / upstreamTruncated / omittedFiles`，`src/client.js` 的 `aiNoticeRow`（`15425-15427` 附近）据此给三态提示。

### 1.2 发给模型的消息

`commitMessagesOf(input, userPrompt, locale)` 产出：

- **system（6 条，全英文）**：`You write git commit messages.` / `Reply with the commit message ONLY...` / `First line: a concise subject, at most 72 characters...` / `Then one blank line and a short body...` / `Describe only what the diff shows...` / `Write the commit message in <语言名>. Use that language for both the subject and the body.`；
- **user**：`Write the commit message for these changes.` + 空行 + 所有文件 diff 纯文本拼接 + 设置卡「补充提示词」`commitPrompt`（≤ `COMMIT_MAX_PROMPT_CHARS = 2000`，标 `style only`）；
- `commitLanguageOf(locale)`（`src/host/commit-message.js:100-122`）白名单把界面语言 tag 映射成自然语言名，未列出 → `English`；客户端 `aiRun` 传 `locale: activeLocaleOf(props.ctx)`。

调用参数：`provider/model`、`temperature: 0.2`、不设 `maxTokens`、思考强度尽量 `off`（`quietOffEffortOf`）、`sessionId`。

### 1.3 过多 vs 不够、可优化点

**不够**：

- **未跟踪文件完全看不到**：`git diff` 不含 untracked，`summary().changes.untracked` 明明有数据却没用。本次改动若是新增文件（最常见的提交类型之一），模型只能靠猜。
- **没有变更元信息**：分支名、状态分组（新增/修改/删除/重命名）、文件清单、±统计一律没有，模型只见逐行 patch。
- **staged 与未暂存合并且无标注**：`commitInputOf` 把两路 patch 拼成一个字符串，同一文件会出现两段 `diff --git`，模型分不清「这次要提交哪部分」，容易把没暂存的改动写进提交信息。
- **中文约束太弱**：这是「不少时候还是英文」的直接原因。system 六条里五条英文、语言要求排最后；user 引导句英文；diff 全是英文标识符；白名单外语言回退 `English`；`zh-Hant-*` 归繁體中文；自定义 prompt 还能以 style-only 覆盖风格。

**过多**：64KB / 60 文件逐行 patch 对「一句话 subject + 短 body」噪声偏大；`-U3` 上下文行占预算但语义密度低；两路合并时同文件重复 diff 白占预算。

**已经做得好、本轮不动**：二进制 / lock 跳过、`truncated` / `omittedFiles` 如实回报、`commitBusy` 单飞防重复扣费、`block-end` 兜底、`partial` 标注、失败带 `provider/model (source)`、`cleanupCommitMessage` 去包裹。

## 2. 设计决策

### D1 简体中文硬基线，不再跟随界面语言

**选了什么**：删掉 `commitLanguageOf()`（白名单函数）与 `locale` 传递链——客户端 `src/client.js` 的 `aiRun` 里 `locale: activeLocaleOf(props.ctx)` 一行、宿主 `commitMessagesOf(input, prompt, locale)` 的第三参数、`commitMessage` 的 `payload.locale`。`commitMessagesOf(input, userPrompt)` 的 system 直接写成中文硬基线（7 条）：

```
你写 git 提交信息。
只输出提交信息本身：不要解释、不要代码围栏、不要引号、不要前后缀。
首行是简洁的主题，不超过 72 个字符，句尾不加句号。
需要时空一行再写简短正文，说明改了什么、为什么改。
只描述 diff 里能看到的改动，不要编造文件、功能或工单号。
提交信息的主题与正文一律用简体中文；技术标识符（文件名、函数名、命令等）保留原文。
只有当用户附加要求里明确指定了另一种语言时才按它写。
```

user 消息的骨架也全部中文化（引导句、分区标题、变更概览标题），避免「英文引导句 + 英文 diff」把语言带偏。自定义 prompt 仍是 user 末尾的 style-only 附加（「附加要求（仅风格与语言；上述规则仍然适用）：」），由 system 第 7 条开一个窄口：显式指定语言时可覆盖。

参数级：`temperature: 0.2`、无 `maxTokens`、`quietOffEffortOf`、`sessionId` 一字不改。

**为什么**：用户要求「生成中文的提交信息」，不是「中文界面生成中文」。上一轮（v0.37.9，`fadcd0f`）把语言绑到界面语言，白名单外回退 `English`、`zh-Hant` 归繁體中文，加上 5 条英文 system 规则与英文 user 引导，约束强度不足以压过 diff 里的英文标识符。`activeLocaleOf()`（`src/client.js:9949-9960`）仍被 `dictionaryOf` / `translatorOf` 使用，另有一处 `activeLocaleOf(ctx).toLowerCase()` 的语言相关格式化（`src/client.js:21113` 附近），因此**只删 `aiRun` 里的一个字段，不删该函数**。

**被否决的备选**：

1. 保留白名单、只把默认值从 `English` 改成 `简体中文` → 否决：中文界面之外仍可能落到其它语言，且 system 仍是英文骨架，用户反馈的问题只被部分缓解。
2. 保留英文 system，在 user 末尾追加一句「请用中文回复」→ 否决：这正是「语言要求排最后 + 英文引导句」的弱化版，v0.37.9 的经验表明它压不过 diff 里的英文标识符；且用户自定义 prompt 也追加在 user 末尾，位置冲突。
3. 生成后做「英译中」后处理 → 否决：需要第二次模型调用（额度翻倍、与 req/2 移除成本提醒的精神相悖），且技术标识符会被误译；本轮不动模型路由。

**影响面（检查项 8）**：
- `src/client.js`：`aiRun`（`15130-15180`）的 `request('commit-message', …)` payload 少一个字段；其余 UI / 词典 / 设置卡不变。
- `src/host/commit-message.js`：`commitLanguageOf` 函数删除；`commitMessagesOf` 签名与 system/user 骨架改写；`commitMessage` 的 `const spoken = commitMessagesOf(input, prompt, payload.locale)` 改两参。`commitRouteOf` / `quietOffEffortOf` / 六种失败码 / `commitBusy` / `partial` / `cleanupCommitMessage` 不变。
- `tests/smoke.mjs`：`1473-1474` 的 `/commit messages/` 与 `/ONLY/`、`2959-2962` 的 D2 断言（含 `locale: activeLocaleOf`、`commitLanguageOf`、`return '简体中文'`、`Write the commit message in ' + language`、`commitMessagesOf(input, prompt, payload.locale)`）失效，须诚实更新为「中文硬基线 + locale 链路已删除」的等价断言；`1420` 的 `new Function` 切片返回列表要去掉不再导出的函数（若删除）。
- `tests/api.test.mjs`：`1127` 的 `assert.match(seen[0].system, /commit messages/)` 失效，须换成中文基线断言；`1107` 的「用户 prompt 不进 system」仍成立、保留。
- `openspec/changes/update-commit-ai-pending-composer/specs/ai-commit-language/spec.md`（历史归档）语义被取代：见 §0.3 与 §5.4。
- `src/host/config.js` 的 `commitPrompt` 字段与设置卡「补充提示词」文案不变（用户仍可写「用中文/英文」）。
- 客户端 `aiNoticeRow` 三态提示、模型胶囊、`aiFollowSession` 不变。

**落点可据以实现**：改 `src/host/commit-message.js` 的 `127-148`（`commitMessagesOf`）、`99-122`（删 `commitLanguageOf`）、`374`（调用）；删 `src/client.js` 的 `15152` 一行；按 §3 更新测试。

### D2 输入信息增强：变更概览 + 分区标注 + 未跟踪文件

**选了什么**（全部在 `src/host/commit-message.js`；`read.js` / `git.js` / `core.js` 零改动）：

1. `commitInputOf(stagedPatch, unstagedPatch, upstreamTruncated, untrackedPatch)` 增**第 4 个可选参数**，三路 patch 组织成 section 列表，`files` 每个条目带 `section` 字段（`'staged'` / `'unstaged'` / `'untracked'`）：
   - `staged` → 「已暂存的变更（本次提交的内容）」
   - `unstaged` → 「未暂存的变更（仅供参考，不要写进提交信息）」
   - `untracked` → 「新增的未跟踪文件（本次未暂存，仅供了解新增了什么）」
   `commitMessagesOf` 按 section 分组渲染标题 + 该段 diff。预算（`bytes` / `files.length` / `dropped` / `omittedFiles`）仍是**跨 section 的全局口径**，超预算摘要 / 极短标记 / omitted-list 逻辑不变；staged + unstaged 的合并顺序保持先 staged 后 unstaged，untracked 追加在最后，故既有 `commitInputOf(staged, unstaged, flag)` 三参调用（含 `tests/smoke.mjs` 的切片）结果不变。
2. **新增** `commitOverviewOf(sums)`（当前仓库中不存在，是本轮新建的纯函数）：从已有 `summary()` 结果生成 `# 变更概览` 段——分支名、四组（staged / unstaged / untracked / conflicted）的计数与每文件一行 `[状态字母] 路径 (+N -M)`，放在 user 消息最前面（diff 之前）。条目形状来自 `src/host/git.js:354-365` 的 `decorate()`：`{ path, origPath, index, worktree, additions, deletions, binary }`；`index` / `worktree` 是 porcelain 状态字母。参数级（不是决策）：每组上限 200 行、路径清洗 `\r\n` 并截 300 字符——理由是把用户可控的路径当作 DATA 塞进结构化标题时防换行注入与消息膨胀，与 §5.5 的注入不变式同源。
3. 未跟踪文件补丁：`commitMessage()` 对 `sums.changes.untracked` 的前 `COMMIT_MAX_FILES` 个条目逐个调 `diff(Object.assign({}, scope, { untracked: true, path: entry.path }))`，复用 `src/host/read.js:286-317` 的既有 `git diff --no-index -- /dev/null <file>` 路径（它已经过 `requireRelativePath` 与「不得越出仓库」围栏校验，且会把 header 重写成仓库相对路径），拼成 `untrackedPatch`。二进制 / lock 文件由**新增**的 `commitSkipOf(name)`（从现有 `COMMIT_BINARY` 与 lock 正则抽出的纯函数）统一跳过，与 `commitInputOf` 共用同一张表。单个文件失败静默跳过（补充信息的容错，与 `src/host/git.js:349` 的 `untrackedStatOf` 同款 `catch (error) { void error }`）。`input.files.length === 0` 时「nothing to describe」与「only-ignored-changes」判定沿用原口径，不因新增 section 改变。
4. 响应顶层 `input` 字段集合不变（`files / bytes / dropped / truncated / upstreamTruncated / omittedFiles`）；`files` 是内部统计数字，客户端只按这些顶层字段给三态提示，故 `aiNoticeRow` 不变。

**为什么**：§1.3 的三处「不够」都能用现有只读数据补齐，不需要新 git 调用形态、不需要客户端新字段、不动 `summary()` / `diff()` 实现，符合用户选项「不动预算常量 / 不跨客户端传新字段」。分区标注同时缓解「过多」里的重复 diff 语义问题——模型至少知道哪段才是本次提交。

**代价与性能（检查项 7、14）**：`diff()` 对每个 untracked 文件跑一次 `git diff --no-index` spawn，且 `summary()` 内部的 `untrackedStatOf` 已经逐个跑过一次 `--no-index --numstat`；本轮确实**重复了一次**同类 spawn。这是有界代价：上限 `COMMIT_MAX_FILES = 60` 个、每个 `diff()` 自带 400KB 截断、`commitBusy` 单飞窗口（`commitMessage` 的 `try/finally`）覆盖整条链路，且 `diagnostics` 的只读旁路（`AGENTS.md` 不变量 21）仍只记子命令 / cwd / startedAt，不存完整 argv。串行实现（不用 `Promise.all`）避免一次并发 60 个 git spawn 打满宿主；`commitMessage()` 已有 `commitBusy` 保护，慢加载时不会叠加第二次调用。若后续实测太慢，属于 §5.6 的遗留风险，本轮不引入并发或缓存。

**被否决的备选**：

1. 改 `src/host/read.js` 的 `diff()` 让普通 `git diff` 也包含 untracked → 否决：`diff()` 是 30+ 处调用共用的只读方法，改它会影响变更列表 / diff 预览 / 提交详情；`--no-index` 单文件路径已经在 `read.js:286` 存在，复用即可。
2. 用 `git status --porcelain` 直接拼路径清单、完全不取新建文件内容 → 否决：只能缓解「没有变更元信息」，无法缓解「新建文件完全看不到」（模型仍猜不到新增文件里写了什么）；而 `summary()` 已经给出 `changes.untracked` 条目与 `+N` 统计。
3. 让客户端传 `pendingPaths`、把 diff 收窄到待提交区 → 否决：用户选项明确排除「再做输入聚焦」，且需要新增跨半字段与宿主入参校验。
4. 提高 `COMMIT_*` 预算来容纳更多 diff → 否决：用户选项明确不动预算常量，且 §1.3 判定信息偏「过多」而非「过少」。

**影响面**：
- `src/host/commit-message.js`：`commitInputOf`（`51-97`）、`commitMessagesOf`（`127-148`）、`commitMessage`（`339-440`）+ 新增 `commitOverviewOf` / `commitSkipOf`；`read.js` / `git.js` / `core.js` / `http.js` 方法表与信任围栏零改动。
- `tests/smoke.mjs`：`1420` 的 `new Function` 切片返回列表补 `commitOverviewOf`；`1449-1469` 的 `commitInputOf` 三参调用保持不变；新增 section / 概览 / skip 复用断言。
- `tests/api.test.mjs`：新增真仓库集成用例（新建未跟踪文件 + 已暂存 + 未暂存，检查 `seen[0].messages[0].content[0].text` 的分区标题、概览行、未跟踪补丁）。
- `src/client.js`：零改动（响应顶层字段集合不变）。
- `CHANGELOG.md`：新增 Unreleased 条目。

**落点可据以实现**：`commitInputOf` 第 4 参数默认 `''`；section 常量表 `COMMIT_SECTIONS` 定义在本文件顶部；`commitMessagesOf(input, userPrompt, overview)` 的第三参数改为**概览文本**（不再是 locale；见 D1，两个决策同改一处，以 D1 的「删 locale 链」为准，D2 的第三参数是另一个用途，不冲突——见 §2 冲突说明）。`overview` 缺省（`undefined` 或非字符串）时按空串处理，不渲染概览段——`tests/smoke.mjs:1472` / `1478` 的两参切片调用与 `tests/api.test.mjs` 的既有用例因此不必改写签名。

### D3 去掉额度提示

**选了什么**：`src/client.js` 删三处 JSX——compact 分支 AI 按钮的 `title: t('changes.aiQuota')`（`15441`）、compact 末尾整行 `E('span', { className: 'dig-commit-ai-hint dig-commit-ai-hint-block' }, t('changes.aiQuota'))`（`15451`）、非 compact 的 `E('span', { className: 'dig-commit-ai-hint' }, t('changes.aiQuota'))`（`15468`）；删 21 门词典（ZH / EN / 19 门 `LOCALES`，`src/client.js:106` / `573` / `1046`）的 `changes.aiQuota` 键（共 21 处 + 测试/文档中的引用不计）；删两条随之孤儿化的 CSS（`.dig-commit-ai-hint{...}`、`.dig-commit-ai-hint-block{...}`，`src/client.js:20102-20103`）。`.dig-commit-ai` 容器（`20101`）、`.dig-commit-ai-note`（`20104`）、`.dig-commit-ai-follow`（`20105`）、compact note CSS（`20106`）保留。

**为什么**：用户明确说「使用的用户知道自己的行为以及结果，不用刻意提醒」。键留在词典里会让 `tests/smoke.mjs:962-992` 的「21 门词典键集一致」断言继续要求同步维护一个不再渲染的字符串。

**被否决的备选**：
1. 只删渲染、保留词典键与 CSS → 否决：留下孤儿键与孤儿 CSS，与仓库「21 门词典逐门一致」「删除废弃键」的既有做法（`CHANGELOG` v0.36.0 删 `settings.diff.inline` / `inlineHint`）不一致。
2. 只删中文词典、其它 20 门留着 → 否决：直接破坏键集相等性断言（`smoke.mjs:992` `assert.deepEqual(keyLines(...), zhKeys)`）。
3. 把提示改成 tooltip 保留 → 否决：用户要「去掉」，换成别的位置仍是刻意提醒。

**影响面**：`src/client.js` 三处 JSX + 21 处词典键 + 2 条 CSS；`tests/smoke.mjs` 新增「`changes.aiQuota` 在 21 门词典与渲染中清零」断言；`docs/plans/2026-11-27-four-fixes-design.md:186`、`CHANGELOG.md`、`openspec/changes/update-commit-ai-pending-composer/` 里出现 `changes.aiQuota` 的**历史记录不动**（见 §4.2）。两种布局（compact / 非 compact）的提交框其余元素（AI 按钮、模型选择器、撤销链接、提示行、提交按钮）一字不改。

### D4 优化点的取舍边界与交付形态

**选了什么**：req/1 前半的三个分析题以 §1 的梳理 + 首轮回复作为交付物；§1.3 的优化点分三类处置：①**落地**——中文硬基线（D1）、输入信息增强（D2）；②**列为结论但不落地**——改预算常量、收窄 diff 到待提交区、加上下文行数控制、输出重试、词级 diff；③**明确不做**——见 §4。req/2 由 D3 落地。

**为什么**：用户选择题把范围框在「语言+输入信息一起落地」，且明确「不动预算常量与模型路由、不跨客户端传新字段」；把分析结论与代码改动分开，可以避免把「梳理」误读成「重构整个 AI 提交链路」。

**被否决的备选**：把 §1.3 所有优化点都排进本轮实现 → 否决：违反用户选项，且会把范围撑成跨宿主的迁移（预算、diff 采集、客户端字段、输出重试同时改）。

**影响面**：无代码影响；决定 §3 的验证范围与 §4 的「不做」清单，以及 `CHANGELOG.md` 里「本轮做了什么 / 只作为结论给了什么」的写法。

### 决策之间的冲突消解（检查项 9）

- D1 与 D2 都改 `commitMessagesOf` 的签名：D1 删掉第三参数 `locale`，D2 需要一个「概览文本」参数。**统一结论**：`commitMessagesOf(input, userPrompt, overview)` 的第三参数是概览文本（必需、由 `commitOverviewOf(sums)` 生成），与 locale 无关；D1 的「删 locale 链」仍然成立（客户端不再传 `locale`，宿主不再读 `payload.locale`）。以本条为准，D1 影响面里写的「签名改写」与 D2 落点里写的「第三参数改为概览文本」是同一件事的两个侧面。
- D2 新增 `files[].section` 与 D1 的「响应字段集合不变」：不冲突——`section` 是 `commitMessagesOf` 内部渲染用的条目字段，`input` 的顶层字段集合不变；`commitMessagesOf` 的 `input.files.map((file) => file.body)` 改为按 section 分组渲染，故 `section` 必须可缺省（三参旧调用 / smoke 切片传的 `{ path, body }` 对象没有 `section`，按 `staged` 处理）。
- D2 的 `commitSkipOf` 与既有 `COMMIT_BINARY` / lock 正则：抽成纯函数但**判定口径一字不变**，smoke 的 `dropped` 计数断言必须保持 `2`（`1449-1453`）。

## 3. 验证（检查项 6、12、14）

| 命令 / 断言 | 目的 |
|---|---|
| `node --check src/client.js` + `node --check src/host/*.js` | 语法 |
| `node tests/smoke.mjs` | 更新 D1/D2 的失效断言（见 D1 影响面逐条列表）：`1473-1474` 的 `/commit messages/` 与 `/ONLY/` 换中文基线、`1420` 的切片返回补 `commitOverviewOf`；新增：`commitMessagesOf` 中文硬基线（system 含「简体中文」、不含 `Write the commit message in ' + language`）、`commitLanguageOf` 已删除、`locale: activeLocaleOf(props.ctx)` 已从客户端消失、`commitOverviewOf` 纯函数在真实 `summary` 形状上的输出（分支 / 四组 / 状态字母 / ± 统计 / 路径清洗与 200 行 / 300 字符上限）、三 section 与 section 缺省回退、`commitSkipOf` 与 `COMMIT_BINARY` 口径一致、`changes.aiQuota` 在 21 门词典与渲染中清零、`.dig-commit-ai-hint` CSS 清零 |
| `node --test tests/api.test.mjs` | 新增真仓库集成用例：未跟踪文件 + 已暂存 + 未暂存同时存在，断言 `seen[0].messages[0].content[0].text` 含三段分区标题、概览行、未跟踪文件内容；`1127` 的 `/commit messages/` 换中文基线断言；`1107` 保留 |
| `npm test` | 全套（smoke + api + graph + repos + date-format）；注意 `CHANGELOG.md` 记载的既有基线失败 `tests/api.test.mjs` 的 `pull defaults to merge` 与本轮无关，若出现须复跑改前基线确认 |
| `node scripts/ssr-check.mjs` | 四座位真渲染；只删三处 JSX 与词典键，不应影响 SSR needle。**本机 default profile 无可解析 `react`，脚本按自身设计跳过**；需用临时 `DSH_HOME` + `profiles/web/node_modules/.ignored/react@18.3.1` 与 `react-dom` 复制成同级目录后真跑，四座位输出 `OK`。这是环境事实，不是设计假设 |
| `git diff --check` | 空白 |
| `openspec validate --changes --strict --json` | 校验 4 个 change（3 个历史归档 + 本轮 `update-ai-commit-input`）全部 `valid: true`；**不修改**历史归档 spec（见 §5.4）。注意 `npx openspec` 在本机因 `~/.npm` root-owned 缓存报 `EPERM`、且 `--strict --json` 不带 `--changes` 会答 `Nothing to validate`，故用已安装的 `/usr/local/bin/openspec` 加 `--changes` |
| `git archive HEAD` 到临时目录后 `node --test --test-name-pattern="pull defaults to merge"` | 确认 `tests/api.test.mjs:647` 的唯一失败是改前基线、与本轮无关 |
| `CHANGELOG.md` Unreleased 条目 | AGENTS.md「变更记录纪律」 |

实现后实测：`node --check` 全绿、`smoke 94/0`、`npm test` 187 通过 1 既有基线失败、四座位 SSR OK、`git diff --check` 干净、`openspec validate --changes` 四个 change 全 valid。数值与 §4.1 的取舍共同构成本轮验收证据；`CHANGELOG.md` 已按实测值记录。

## 4. 明确不做与易误判范围（检查项 16、17）

### 4.1 明确不做（逐条理由）

| 不做 | 理由 |
|---|---|
| 改 `COMMIT_TOTAL_BYTES` / `COMMIT_FILE_BYTES` / `COMMIT_FILE_LINES` / `COMMIT_MAX_FILES` | 用户选项明确不动预算常量；§1.3 判定信息偏「过多」而非「过少」 |
| 把 diff 收窄到待提交区 / 加跨客户端字段 | 用户选项明确排除「再做输入聚焦」 |
| 改 `src/host/read.js` / `src/host/git.js` / `src/host/core.js` | 复用既有 `--no-index` 路径与 `summary()` 结果即可，避免牵动 30+ 处只读调用 |
| 加 `maxTokens`、改 `temperature`、改 `quietOffEffortOf`、改六种失败码 | issue #7 / #36 的既有结论；本轮只改发给模型的文本 |
| 加新 UI 文案键、改设置卡、改 `src/host/config.js` 的 `Config` 字段 | D3 是**删**键；D1 的语言覆盖走既有 `commitPrompt` 字段 |
| 改历史归档 change 文件 | 历史归档记录的是当时的决策，不是当前代码契约；语义取代关系写在 §5.4 与本文件，并以 CHANGELOG 标注。**例外**：交付纪律抬到 l2 后新增 `openspec/changes/update-ai-commit-input/` 四件产物（见文首修订），它只记录本轮决策、不改任何历史归档文件 |
| 不替用户重启 `dsh web` | AGENTS.md 纪律：宿主半改动只提示用户需重启，隔离实例由自己起、自己杀 |
| 不发版、不加需求范围外的新功能 | 用户没要求；`npm version` 与 Release 流程不在本轮。新增的 OpenSpec change 属交付产物而非功能 |

### 4.2 容易被当作范围、实际不做（逐条表态）

- `CHANGELOG.md` / `docs/plans/2026-11-27-four-fixes-design.md:186` / `openspec/changes/update-commit-ai-pending-composer/` 里出现的 `changes.aiQuota` 字样：**历史记录，不改**。D3 只清 `src/client.js` 与测试。
- `settings.commit.promptHint` 里「subject 用中文」的示例文案：**不改**——它是设置卡的示例，不是生成结果的语言约束；D1 的默认中文不依赖它。
- `changes.aiNotice*` 三态提示 / `changes.aiPartial` / `changes.aiFailed` / `changes.aiFixed`：**不改**——响应顶层 `input` 字段集合不变。
- 模型选择器 `ModelRoutePicker` / `aiFollowSession` / `commitModels` / `commitEfforts`：**不改**。
- `activeLocaleOf()` 函数本体：**不删**（`dictionaryOf` / `translatorOf` 与 `21113` 附近的格式化仍用），只删 `aiRun` 里的一处字段。
- `commitBusy` 单飞 / `diagnostics` 只读旁路 / `isTrusted` 信任围栏：**不改**，但必须继续覆盖新增的未跟踪 diff 调用（见 §5.5）。
- 输出侧（`collectCommitStream` / `cleanupCommitMessage` / `partial`）：**不改**；§1.3 的「输出内容被截断」是上一轮已修好的问题。

## 5. 边界、风险与回退

### 5.1 最坏后果与影响范围（检查项 18）

- **最坏情况**：`commitMessagesOf` 的 system 中文骨架写错或 `commitOverviewOf` 处理 `summary` 的形状不符 → 模型收到的 user 消息为空 / 结构错乱，AI 按钮返回 `empty-output` 或生成一段无关文字；`commitInputOf` 第 4 参数处理不当 → 三路 patch 预算口径被破坏，超预算文件静默消失；未跟踪 diff 调用越出仓库 → 读到仓库外文件内容并进模型上下文。
- **影响范围**：仅「AI 写提交信息」一次按钮点击的 `commit-message` 路由（`src/host/http.js:37` 方法表）；不影响提交/推送/stage/diff 预览/历史等其余方法；不写仓库、不改 `index`、不动 `Config`；`commitBusy` 保证同一时刻只有一次调用。面板其余部分（`aiNoticeRow`、提交框、词典）不受影响。
- **不会**影响用户数据：`summary` / `diff` 都是只读 git 调用，`commit-message` 不在 `WRITE_METHODS`（`src/host/core.js`）；无 localStorage / 无 Config 写入。

### 5.2 回退路径（检查项 19）

全部改动都是源码文本与测试断言，`git revert` 单个提交即可完整回退，无数据格式迁移、无持久化 schema 变更、无外部接口字段增删（请求 payload 只**少**一个可选字段 `locale`，宿主不再读它；响应顶层字段集合不变）。

**唯一外部可见的语义变更，单独标出**：生成的提交信息语言从「跟随界面语言（白名单外英文）」变为「一律简体中文」，且 `locale` 字段不再被宿主消费。对英文界面用户这是行为改变——这正是 req/1 的要求（§0.3 解释表），无法两全。处置：①`CHANGELOG.md` 明确标注为行为变更；②保留 `commitPrompt` 的窄口，用户可在设置卡显式写「write in English」恢复英文；③`openspec/changes/update-commit-ai-pending-composer/specs/ai-commit-language/spec.md` 的历史要求与本轮语义的关系见 §5.4。

### 5.3 决策之间互相依赖的回退顺序

D1 与 D2 同改 `commitMessagesOf`，回退按提交粒度整体回退，不做单决策的部分回退；D3 是独立的客户端改动，可单独回退。

### 5.4 与历史 OpenSpec spec 的语义取代（检查项 15、19）

`openspec/changes/update-commit-ai-pending-composer/specs/ai-commit-language/spec.md` 要求 `aiRun()` SHALL 传 `locale`、`commitMessagesOf` MUST 白名单映射、`未列出 → English`。本轮 D1 与之**直接冲突**。处置：该文件是上一轮（`fadcd0f`）的归档产物，记录当时决策，本轮不改它；本轮另起的 `openspec/changes/update-ai-commit-input/specs/ai-commit-input/spec.md` 用「简体中文硬基线与自定义 prompt 的窄口」取代其语义，并在 `proposal.md` 的「外部可见的语义变更」段显式标注。`openspec validate --changes --strict --json` 只校验格式、不校验代码与归档 spec 的一致性，故四个 change 全 valid。语义取代关系写在本文件 §0.3、§5.2 与 `CHANGELOG.md` 的 Unreleased 条目中。历史 `tasks.md` / `design.md` 中「D2 界面语言进 system 指令」的表述同理保留不动。

### 5.5 安全与权限边界（检查项 20、15）

| 既有不变式 | 本轮如何保持 |
|---|---|
| `isTrusted(req)` 两条信任围栏（loopback Host 或 `Sec-Fetch-Site: same-origin/same-site`；`src/host/http.js:156` / `205`） | `commit-message` 仍是既有方法表条目，不新增路由、不动围栏 |
| `WRITE_METHODS` 与 `withRepoLock`（`src/host/http.js:228`；`src/host/core.js`） | 不新增写方法；`commit-message` 仍是只读、不排队 |
| git 调用一律 argv 数组、用户输入先过 `requireAbsolute` / `requireRef` / `requireRelativePath`（AGENTS.md 不变量 3） | 未跟踪 diff 复用 `src/host/read.js:286-317` 的 argv 形式与 `requireRelativePath`（`core.js:90-96`），并保留 `absolute !== root && !absolute.startsWith(root + path.sep)` 的仓库内围栏；`path` 来自 `summary().changes.untracked[].path`（`git status --porcelain -z`），不是直接来自请求 payload |
| `repoRootOf` 的 `requireAbsolute(payload.repoRoot, 'repoRoot')`（`src/host/git.js:196-210`） | `scope` 原样传给新 `diff()` 调用 |
| 自定义 prompt 是 DATA、不进 system（防注入） | D1 仍把 `commitPrompt` 追加在 user 末尾并标注「仅风格与语言」；D2 的 `# 变更概览` 路径来自 git 状态、清洗换行并截 300 字符，同样作为 DATA |
| `diagnostics` 不存完整 argv（AGENTS.md 不变量 21） | 新增调用走 `runGit`，诊断仍只记 `args[0]` / cwd / startedAt；不把 `commit-message` 加入 `WRITE_METHODS` |
| 破坏性操作 `confirm: true`（不变量 4）与撤回句柄（不变量 15） | 本轮无任何写操作，无关 |
| 词典 `t` 必须是函数、21 门逐门一致（不变量 10） | D3 同步删 21 处键，`smoke.mjs:962-992` 键集相等性断言仍须通过 |
| 客户端只 require 基线 `react`（不变量 1）、宿主只 import `node:` 与相对模块（不变量 2） | 不新增 import；`commitOverviewOf` / `commitSkipOf` 是本文件内纯函数 |
| hooks 依赖数组渲染期求值（不变量 12） | 客户端只删 JSX 与一个 payload 字段，不动 hooks |

### 5.6 已知但本轮不解决的遗留风险（检查项 21）

1. **未跟踪 diff 的重复 spawn**：`summary()` 的 `untrackedStatOf` 已逐个跑过 `--no-index --numstat`，D2 再跑一次 `--no-index`（上限 60 个）。影响：大仓库首次点 AI 按钮可能多出最多 60 次串行 git spawn，落在 `commitBusy` 单飞窗口内，表现为生成变慢。建议：后续若实测慢，把 `untrackedStatOf` 的 `--numstat` 结果复用或改为有上限的并发；本轮不引入并发/缓存（§2 D2 代价段）。
2. **模型仍可能偶发输出英文**：中文 system 骨架 + 中文 user 引导显著降低概率，但模型行为不是硬保证；本轮不做「生成后检测 + 重试」（会消耗双倍额度、与 req/2 精神相悖），也不做后处理翻译（D1 备选 3）。用户可用 `commitPrompt` 再强调。
3. **64KB / 60 文件预算不变**：超大改动仍会有 `omittedFiles` 与「信息可能不完整」提示——既有 `aiNoticeRow` 三态提示如实告知，本轮不修（§4.1）。
4. **两路 `diff()` 各 400KB 上限不变**：上游 `truncated` 继续透传，客户端 `changes.aiNoticeUpstream` 提示不变。

## 6. 符号与路径确证表（检查项 12、13、14；实现后复核版）

> 下列行号与状态均为**实现后**用 `grep -n` / `grep -c` 逐个复查所得（2026-12-07 复核）。改动前曾写「`commitOverviewOf` / `commitSkipOf` / `COMMIT_SECTIONS` 当前仓库中不存在」，实现后已落地，故本表改为「本轮新增且现已存在」。

| 设计里提到的名字 | 真实位置（`grep -n` 确证） | 状态 |
|---|---|---|
| `commitMessage` / `commitInputOf` / `commitMessagesOf` / `commitOverviewOf` / `commitSkipOf` / `cleanupCommitMessage` / `collectCommitStream` / `commitRouteOf` / `quietOffEffortOf` | `src/host/commit-message.js:410` / `:78` / `:171` / `:134` / `:46` 及其余同文件函数声明 | 全部存在；`commitLanguageOf` 已删除（`grep -c "function commitLanguageOf"` = 0） |
| `COMMIT_MAX_PROMPT_CHARS` / `COMMIT_TOTAL_BYTES` / `COMMIT_FILE_BYTES` / `COMMIT_FILE_LINES` / `COMMIT_MAX_FILES` / `COMMIT_SUMMARY_LINES` / `COMMIT_BINARY` | `src/host/commit-message.js:14` / `:18-23` | 存在，值不变 |
| `COMMIT_LOCKFILE` / `COMMIT_SECTIONS` / `COMMIT_OVERVIEW_GROUPS` / `COMMIT_OVERVIEW_LINES` / `COMMIT_OVERVIEW_PATH_CHARS` | `src/host/commit-message.js:24` / `:28` / `:35` / `:41` / `:42` | **本轮新增**，现已存在（D2 的两个扩展点） |
| `aiRun`（`const aiRun = async () =>`，非 `function` 声明） | `src/client.js:15149` | 存在；`locale: activeLocaleOf` 已删（`grep -c` = 0） |
| `activeLocaleOf` / `dictionaryOf` / `translatorOf` / `dictionaryFor` | `src/client.js:9928` / `:9941` / `:9949` / `:9905` | 存在、本体保留；只删 `aiRun` 的一处字段 |
| `ZH` / `EN` / `LOCALES` | `src/client.js:106` / `:572` / `:1044` | 存在；`changes.aiQuota` 21 处已删（`grep -c "changes.aiQuota" src/client.js` = 0） |
| `.dig-commit-ai` / `.dig-commit-ai-note` CSS | `src/client.js:20113` / `:20114` | 存在、保留；`.dig-commit-ai-hint` / `-block` 两条已删（`grep -c "dig-commit-ai-hint" src/client.js` = 0） |
| `aiNoticeRow` / `className: 'dig-commit-ai'` 容器 | `src/client.js:15440` / `:15474` | 存在，不变 |
| `summary` / `stats` / `diff` | `src/host/read.js:23` / `:94` / `:278` | 存在；`read.js` 零改动 |
| `decorate` / `classify` / `untrackedStatOf` / `repoRootOf` / `MAX_DIFF_CHARS` | `src/host/git.js:354` / `:257` / `:331` / `:196` / `:64` | 存在；`git.js` 零改动 |
| `requireRelativePath` | `src/host/core.js:90` | 存在；`core.js` 零改动 |
| `payload.untracked === true` 分支与 `--no-index /dev/null` | `src/host/read.js:286-317` | 存在（D2 依赖的**既有能力**，不是假设） |
| `commitModel` / `commitPrompt` Config 字段 | `src/host/config.js:39` / `:41` | 存在，不变 |
| `commit-message` / `commit-models` / `commit-efforts` 方法表、`isTrusted`、`WRITE_METHODS.has` | `src/host/http.js:37-39` / `:156` / `:228` | 存在，不变 |
| `tests/smoke.mjs` 的 `new Function` 切片 | `:1420`（既有）+ `:3217`（本轮新增） | 存在，本轮更新与补充 |
| `tests/api.test.mjs` 的 `withServices` / `fakeLlm` | `:1035` / `:1079` | 存在，本轮新增用例 |
| `scripts/ssr-check.mjs` | 仓库根目录 `scripts/` | 存在 |
| `.dsh/design/task-6b4b408a-2885-4177-9da8-07f7279066f7.md` | `.dsh/design/` | 存在（`record_design` 摘要） |
| `openspec/changes/update-ai-commit-input/{proposal,design,tasks}.md` 与 `specs/ai-commit-input/spec.md` | `openspec/changes/update-ai-commit-input/` | **本轮新增**（l2 交付产物），`openspec validate --changes --strict --json` 四个 change 全 valid |
| `openspec/changes/update-commit-ai-pending-composer/specs/ai-commit-language/spec.md` | 历史归档 | 存在，不改（§5.4 语义取代） |

**依赖项能力核对**：D2 假设「`diff({ untracked: true, path })` 能返回仓库相对 header 的补丁」——`src/host/read.js:286-317` 确证已实现（含 `--no-color --no-ext-diff -U3 --no-index`、exit code 1 视为数据、header 重写、`MAX_DIFF_CHARS` 截断）。D2 假设「`summary().changes.untracked` 条目带 `path` / `index` / `worktree` / `additions` / `deletions`」——`src/host/read.js:75-81` 与 `src/host/git.js:354-365` 的 `decorate` 确证。**无「假设能力已具备但实际没有」的项**；本轮新增的三个纯函数与三个常量都在 §6 表中标为「本轮新增且现已存在」，不是对既有能力的假设。

**确证方式**：`grep -n` 逐项对 `src/client.js` / `src/host/*.js` / `tests/smoke.mjs` / `tests/api.test.mjs` 检索，并用 `grep -c` 数 `locale: ` 标记与 `changes.aiQuota` 出现次数（改后 21 个 `locale:` 标记、`src/` 下 0 处 `changes.aiQuota`）。若后续发现某符号位置漂移，用 `grep -n "<符号>" src/host/commit-message.js src/client.js` 重新定位，不要凭本表记忆改文件。
