# 空「待提交」区点击提交/提交并推送的友好提示设计

日期：2026-12-21
任务：`task-133c3603-4f30-4cc0-a94b-78de13d8af22`
对应 `.dsh/design/task-133c3603-4f30-4cc0-a94b-78de13d8af22.md` 的 D1–D4（本文件为完整草稿，摘要以本文件为准）。

## 0. 需求与对齐结论

原始需求（objective 唯一编号项，记为 req/1）：

> 当变更文件仅在变更列表中，但是没有增加到「待提交」中时，点击「提交」或者「提交并推送」的时候会报错误（其中包括变更的文件名等信息），优化这里的提示为「待提交中没有文件，请将需要提交的文件增加到待提交列表」即可。

对齐结论（分析阶段）：

- 触发场景：变更文件只在变更列表、`pendingPaths` 为空。
- 两个入口：「提交」「提交并推送」共用 `ChangesPanel.submit(push)` → `Panel.onCommit`，`push` 只是布尔参数；`Ctrl+Enter` 也走同一 `submit`。
- 确切文案由用户逐字给定；「即可」限定本轮只做这一处提示优化。
- 歧义消解：旧语义在 `pendingPaths` 为空时回退为「提交整个 git index」。用户给出的文案要求「将需要提交的文件增加到待提交列表」，等于确认提交按钮只服务待提交区，故排除「保留回退提交整个 index」的解释；本轮不保留该回退，也不新增「空态时自动把变更列表文件加入待提交区」的解释（那会替用户选择文件并改变提交内容）。
- 完成判据：两个按钮在待提交区为空时不再发出 `commit` 请求、不再出现 git 原文与文件名，只显示这句友好提示；待提交区非空时的提交/推送/pathspec 行为一字不变，草稿与 `amend` 状态也不被清空。

## 1. 现状与根因（逐符号确证）

| 落点 | 事实 |
|---|---|
| `src/client.js:15402` | `ChangesPanel` 的 `submit = async (push)`，`15406` 调 `props.onCommit(draft, amendDraft, push === true)` |
| `src/client.js:15652 / 15683 / 15688` | 两个变体提交框的「提交」「提交并推送」按钮与 `Ctrl+Enter` 都汇聚到 `submit` |
| `src/client.js:19471–19483` | `Panel` 的 `onCommit`：`const paths = [...pendingPaths]`；非空走 `run('commit', {…, paths, pathspec: true})`，否则走无 paths 的 `run('commit', …)` |
| `src/client.js:17530–17553` | `run(method, payload)` 内部只把 `request(...)` 包在 `guard()` 里 |
| `src/client.js:17135–17155` | `guard()` 捕获 `work()` 的抛错，写 `setError(failure.message)` / `setErrorCode(failure.code)`，返回 `undefined` |
| `src/client.js:16714 / 16717` | `error` / `errorCode` 两个 state 声明在 `Panel` 内、`onCommit` 之前 |
| `src/client.js:19001–19019` | `errorHint` 命名错误映射 + `banner` 渲染；`errorHint !== null` 时显示友好句、raw message 放 `title` |
| `src/host/write.js:228–272` | `commit()`：`git commit -m <msg>`；`pathspec: true` 时带 `-- <paths>`；`push === true` 要求 `confirm: true` |
| `src/host/git.js:163–170` | `git()` 非零退出抛 `PanelError('git-failed', 'git ' + args.join(' ') + ' failed: ' + detail)`，`detail` 取 stderr |
| `src/host/http.js:226–239` | `WRITE_METHODS` 队列 + `PanelError` 转 `{ok:false, error:{code,message}}` |
| `src/client.js:10090–10144` | `request()` 把非 ok 响应转成带 `code` 的 `Error` 抛出 |

根因：`pendingPaths` 为空 → `onCommit` 无 paths 的 `run('commit')` → 宿主 `git commit -m` 在 index 为空时失败，stderr 是 `git` 打印的 "nothing to commit" 与变更文件名单 → `git-failed` 的 message 原样经 HTTP 回传 → `guard()` 写进 `error` → `errorHint` 为 null → 横幅原文展示（含变更文件名），与用户描述一致。

**关键实现约束（初版摘要的错误假设已纠正）**：`guard()` 只包住 `run()` 内部的 `request`，`onCommit` 里 `throw` 不会进 `setError`，反而成为 `submit` 的未处理拒绝。因此必须在 `onCommit` 内显式 `setError(...)` / `setErrorCode(...)`。

## 2. 决策

### D1 在客户端 `onCommit` 前置守卫，宿主半零改动

- 选了什么：在 `src/client.js:19471` 的 `onCommit` 里，`const paths = [...pendingPaths]` 之后删除三元 else 分支；`paths.length === 0` 时 `setError(t('error.emptyPending'))`、`setErrorCode('empty-pending')`、`return undefined`。非空时保留唯一一条 `await run('commit', { message, amend, push: push === true, confirm: push === true, paths, pathspec: true })`（含既有 `ignoredPaths` toast 逻辑）。
- 为什么：唯一的汇聚点且在 `run()` 之前。两个按钮与 `Ctrl+Enter` 都不发请求、不进 `WRITE_METHODS` 队列、不触发 `run` 里的 `refresh()`，也不会清空 `PENDING_KEY`；`push === true` 不到 `confirm: true` 守卫。`return undefined` 让 `submit` 走既有 `if (data === undefined) return false`，草稿与 `amend` 按 issue #35 保留。
- 被否决的备选及原因：
  - 宿主返回 `{ skipped:true, emptyPending:true }`：协议变更，且 `run` 的 `result !== undefined` 分支会 `refresh()` 并清空 `PENDING_KEY`，语义与「只改提示」不符。
  - 在 `ChangesPanel.submit` 判断：要给组件新增 `pendingPaths`/错误写入 prop 接线，且 `Ctrl+Enter` 与两处按钮都在此组件内、改动面更大；`⋯` 菜单不经它。
  - 禁用按钮：用户要求的是「点的时候」给提示，且禁用会绕过 `Ctrl+Enter` 的提示需求。
  - toast：`pushToast`（`17991`）/ `ToastStack`（`13865`）是短暂提示，不清理既有错误横幅，也无法表达「这是一次失败的提交」。
- 影响面：仅 `src/client.js` 的该回调。`src/host/*`、`WRITE_METHODS`（`src/host/core.js:77`）、信任围栏（`src/host/http.js:156`）、`tests/api.test.mjs`、`⋯` 菜单 `submitDialog` 的 `commitMsg` 分支（`18756–18762`，不经过 `onCommit`）全部不动。三个座位（better-sidebar / 原生右栏 / 主对话区）共用同一个 `Panel`（不变量 6），行为一致。

### D2 文案走 21 门词典 + `errorHint` 映射，展示为错误横幅

- 选了什么：ZH（`111`）、EN（`577`）、19 门 `LOCALES`（`1049` 起，每块前有 `/* locale: <tag> */`）同步新增 `error.emptyPending`。ZH 逐字用「待提交中没有文件，请将需要提交的文件增加到待提交列表」，其余 20 门给同义译文。`errorHint`（`19001–19005`）追加第一分支 `errorCode === 'empty-pending' ? t('error.emptyPending')`。
- 为什么：AGENTS.md 不变量 10 要求 `t` 是函数、加键时 ZH/EN/每门 `LOCALES` 一起加；`tests/smoke.mjs:968` 的 `every shipped dictionary carries the same key set as zh` 与 `1032` 的 `client half exposes t(key)` 强制键集一致与键存在。复用既有 `errorHint` 链后，横幅显示友好句、raw message 退到 `title`，与 `push-rejected` 等命名错误完全同款；D1 写入的 `error` 本身就是友好句，即使 `errorHint` 未命中也不会出现 git 原文。
- 被否决的备选及原因：硬编码中文（违反不变量 10，切语言会变成半翻译面板）；新增专用横幅/CSS（「即可」不做 UI 扩展）；用既有 `changes.empty` 等键（措辞不符且语义是列表空态）。
- 影响面：21 个词典块 + `errorHint` 一行；CSS、注册、布局、`LAYOUT_KEY`/`PANES_KEY`/`PENDING_KEY`/`LINEDIFF_KEY`/`TREE_KEY`/`COMMIT_DRAFT_KEY` 全不动。

### D3 验证与变更记录

- 选了什么：`tests/smoke.mjs` 新增用例，直驱 `onCommit` 切片（注入 `pendingPaths`、`t`、`setError`、`setErrorCode`、`run` 桩），断言：空集合零 `run` 调用、`error` 为友好句、`errorCode` 为 `empty-pending`、返回 `undefined`；非空仍带 `paths, pathspec: true` 且 `push === true` 带 `confirm: true`；静态断言 `'error.emptyPending':` 出现 21 次、`errorHint` 映射存在、不再有无 paths 的 `run('commit')`。`CHANGELOG.md` 的 `## Unreleased` 追加一条 fix（格式见 AGENTS.md 变更记录纪律）。
- 为什么：本轮是纯客户端提示优化且不动「有数据才出现」的 chrome，按不变量 7 无需 `layout-probe`；但按不变量 10/12 与既有 smoke 约束必须钉住词典键集与回调接线。既有断言 `tests/smoke.mjs:2865`（`paths: paths, pathspec: true`）、`2873`（`changes.pending` 21 门）、`3267`（`const paths = [...pendingPaths]`）保持通过。
- 验证命令：`node --check src/client.js`、`node --test tests/smoke.mjs`、`npm test`、`scripts/ssr-check.mjs`（`scripts/ssr-check.mjs` 存在，需本地可解析 react 才实际渲染，按脚本设计可能跳过）、`git diff --check`。
- 影响面：`tests/smoke.mjs`、`CHANGELOG.md`；版本号、README 中英文、效果图、`docs/screenshots/`、profile、实例 `node_modules`/tarball 不动，绝不替用户重启 `dsh web`（AGENTS.md 环境纪律）。

### D4 边界、安全、回退与遗留风险

- 来源：AGENTS.md 不变量 3/4/5/15/16、不变量 6、变更记录纪律与「收尾清场」纪律。
- 明确不做（逐条理由）：宿主半任何改动（根因在客户端调用链，且用户只要换提示）；`⋯` 菜单 `commitMsg` 通道（不同触发路径，不在 req/1 的「两个按钮」里）；按钮禁用化（需求要点击后给提示）；新增响应字段/HTTP 方法（协议无关）；`gitLog`/Git output 抽屉与 `title` 的原始信息（本轮不产生 git 原文）；`skipped`/`ignoredPaths`（`17538`/`19479`）提示（待提交区非空时的既有语义，一字不动）；版本号、README、效果图、profile、实例（无发布/无 UI 结构变化）。
- 易被误认为范围内但显式排除：二次确认对话框（只要一句提示，不引入 `ConfirmDialog`）；单独处理 `Ctrl+Enter`（D1 天然覆盖）；修 `⋯` 菜单无暂存时的 git 原文（会把改动扩到 `submitDialog`，属另一条路径）；空态自动把变更文件加入待提交区（会替用户选择文件并改变提交内容）。
- 安全不变式：`isTrusted` 信任围栏、`confirm: true` 破坏性守卫、argv 校验（`requireMessage`/`optionalPaths`/`requireRelativePath`）、`WRITE_METHODS` per-repo 写队列、撤回句柄全部不变；`empty-pending` 只是面板内展示码，不进 HTTP 响应，不新增路由、凭据或文件访问。D1 甚至减少一次写队列请求。
- 最坏后果与影响范围：若守卫误判，用户只会看到这句友好提示，仍可用 `⋯` 菜单「提交已暂存文件」完成提交；不会误提交、不会丢数据、不会推送。影响仅限提交框两个按钮与 `Ctrl+Enter`（三座位共用 `Panel`），不含宿主与其它面板。
- 回退路径：无数据格式迁移、无已发布接口语义变更、无持久化写入；`git revert` 或还原 `src/client.js` / `tests/smoke.mjs` / `CHANGELOG.md` / 本设计草稿即可。唯一外部可见变化正是需求要求的预期行为（提示替换）。
- 本轮不解决的遗留风险：① `⋯` 菜单 `commitMsg` 在 index 为空时仍可能显示 git 原文，建议后续单独处理并补对应触发路径的用例；② `title` 保留 raw message（本场景即友好句，无文件名）；③ 20 门译文未母语校对，按既有词典惯例执行。

## 3. 双向追溯

| 需求/约束 | 决策落点 |
|---|---|
| req/1 两个按钮的报错 | D1（守卫 + 不发请求）、D2（友好句进横幅） |
| req/1 确切文案 | D2（ZH 逐字 + 21 门同步） |
| 对齐结论「不保留回退提交整个 index」 | D1 显式删 else 分支；§0 歧义消解 |
| 不变量 10（词典） | D2 |
| 不变量 12（hooks 依赖求值顺序） | D1 用已声明的 state setter，且 `onCommit` 是普通箭头函数、不涉及依赖数组 |
| 不变量 3/4/5/15/16、信任围栏 | D4 逐条确认不变 |
| 不变量 6（三座位共用 Panel） | D1 影响面、D4 最坏后果 |
| 变更记录纪律、不变量 7 | D3 |
| `⋯` 菜单 `commitMsg` 独立路径 | D1 影响面、D4 显式排除 |

无无来源决策；D1 的显式 `setError`/`setErrorCode` 与初版摘要的 `throw` 假设冲突时，以 D1 为准（已实读 `guard` 边界确证）。
