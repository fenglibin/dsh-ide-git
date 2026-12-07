# 提交信息草稿按当前工作区自动保存（2026-12-07）

> 本文件是本轮需求的完整方案草稿；`.dsh/design/<task-id>.md` 是指向它的摘要。任务级别 l1，设计先于代码。

## 0. 需求编号、对齐结论与歧义

| 编号 | 原始诉求 | 对齐结论 | 落实决策 |
| --- | --- | --- | --- |
| req/1 | 提交信息输入框中输入的信息，没有点击「提交」/「提交并推送」时自动保存，不能因切换 Tab 再切回来丢失 | 根因是 `ChangesPanel` 随 `changes` 区卸载，`useState('')` 丢失；用浏览器本地草稿按当前工作区恢复 | D1、D2 |
| req/2 | 用户自定义答复：不要换仓库根据分别保存，要按当前工作区保存，提交成功后清空 | 不按 `repoRoot` 分组；生命周期与现有 `submit` 一致（成功清空、失败保留） | D1、D3 |
| req/3 | 用户选择题确认：「当前工作区」= 会话 cwd 字符串 `props.cwd` | 浏览器本地 `dsh-ide-git.commitDraft.v1` 存 `{ [cwd]: 文本 }` | D1 |

### 0.1 采用的解释、被排除的解释与理由

- **「自动保存」的时机**：采用**输入变化即写回**（`onChange` 里同步写 localStorage），不用防抖/定时器。理由：切 Tab 是同步卸载，防抖会有最后一帧丢字风险；本仓 `PENDING_KEY`/`PANES_KEY` 等也走同步写；一次输入一次 `setItem` 的成本可忽略。
- **「当前工作区」的键**：采用 `props.cwd`（会话工作目录）。被排除：①全局一份（切工作区看到上一处信息、易误提交）；②按 `sessionId`（同工作区多会话多份草稿，与「当前工作区」字面不符）；③按 `repoRoot`（用户明确否决「换仓库根据分别保存」）。
- **「提交成功后清空」**：沿用 `submit` 既有语义（`setMessage((current) => (current === draft ? '' : current))` 只在本次提交拥有的草稿上清空、请求期间新输入不被覆盖），同步清掉该 cwd 的持久化草稿；`data === undefined`（失败）时什么都不动，草稿保留。
- **只存草稿文本**：不存 amend / AI 提示 / 折叠状态等其它组件状态；用户只要求「输入框中的信息」，且这些都已有各自的生命周期。

### 0.2 反向追溯

| 决策 | 来源 |
| --- | --- |
| D1 新增 `commit draft core` 纯函数与键 | req/1、req/2、req/3；用户两次选择题；既有 `PENDING_KEY`/`PANES_KEY` 的 localStorage 惯例；AGENTS.md 不变量 12 |
| D2 `ChangesPanel` 初值恢复与 onChange 写回 | req/1；`UgitBody`/`UGIT_TABS` 的卸载机制（§1）；不变量 12 |
| D3 `submit` 成功同步清草稿 | req/2；既有 `submit` 语义 |
| D4 验证与防回归 | 对齐结论完成判据⑤⑥；`tests/smoke.mjs` 切片惯例；变更记录纪律 |
| D5 边界、不做、风险与回退 | 对齐结论「明确不做」；AGENTS.md 不变量 1/4/9/10/11 |

## 1. 现状核对（逐个确证）

- `UgitBody`：`src/client.js:14536` 起，`candidates = UGIT_TABS[activeTab].zones`（`UGIT_TABS` 在 `:11221`：`changes` 为 `['dirTree','changes','diff']`，`history` 为 `['history']`）；`changes` 节点在 `:19793` 由 `zoneNodes.changes` 提供，内部是 `changesPane = E(ChangesPanel, …)`（`:19456`）。切到历史 Tab 时该节点不进 `visible` → `ChangesPanel` 卸载。
- `ChangesPanel`：`src/client.js:15197` 起；**改前**是 `const [message, setMessage] = useState('')`，**实现后**是 `useState(() => commitDraftOf(props.cwd))`（`:15212`）；`submit`（`:15402` 起）改前在 `props.onCommit` 返回非 `undefined` 后 `setMessage((current) => (current === draft ? '' : current))`，实现后是 `setMessage((current) => { … saveCommitDraft(props.cwd, next) … })`（`:15412`）。
- 输入框两处 JSX：compact 的 `E('input', …)`（`:15636` 一带）、非 compact 的 `E('textarea', …)`（`:15657` 一带），**实现后** `onChange` 都是 `(event) => updateMessage(event.target.value)`（`:15638` / `:15659`）；`aiUndo` 按钮为 `updateMessage(aiUndo)`（`:15673`）。改前这四处是裸 `setMessage(文本)`、`aiRun` 也是裸 `setMessage`（`:15364` 现在是 `updateMessage`）——**所有接受明确文本的入口都要写回**，否则 AI 写入/撤销的草稿不持久化（D2 影响面）。`grep -n setMessage` 实现后只剩初值声明、cwd effect、函数式清空、`updateMessage` 内部四处。
- 既有 localStorage 键与助手：`PENDING_KEY`（`:11152`）、`PANES_KEY`（`:10925`）、`LAYOUT_KEY`（`:11148`）、`TREE_KEY`（`:10461`）等，都是「模块级常量 + `readX`/`writeX` 纯函数 + `try/catch` 容错」的惯例；本轮沿用。
- `tests/smoke.mjs` 用 `new Function(core + 'return …')` 直驱模块级纯函数（如 `pending dedup core`），本轮沿用该惯例。

### D1 新增 `commit draft core` 与 `COMMIT_DRAFT_KEY`

**选了什么**：在 `src/client.js` 的模块级纯函数区新增带 `/* ---- commit draft core ---- */` / `/* ---- end commit draft core ---- */` 成对标记的 core，含：

```js
const COMMIT_DRAFT_KEY = 'dsh-ide-git.commitDraft.v1'
function readCommitDraftMap() { … }   // 返回 { [cwd]: string }，脏数据一律降级为 {}
function writeCommitDraftMap(map) { … } // try/catch，整表覆盖
function commitDraftOf(cwd) { … }      // 按 cwd 读单个草稿，非字符串/空 cwd 返回 ''
function saveCommitDraft(cwd, text) { … } // 写回；text 为空串时删除该键，不留垃圾
function clearCommitDraft(cwd) { … }   // 提交成功后删除该键
```

`readCommitDraftMap` 对 `null` / 非对象 / 数组 / JSON 解析失败一律返回 `{}`；只保留**字符串键 + 字符串值**，键过长或超长文本按上限截断（与既有 `normalizePanes`/`readPendingMap` 的「存储不可信」纪律一致）。`saveCommitDraft` 只在 `cwd` 是非空字符串时写；空文本删除该键而不是写空串。

**为什么**：用户要求按当前工作区保存、不按仓库分别保存、提交成功后清空；一个按 cwd 分组的表同时满足这三点，且与 `PENDING_KEY` 的 `{ [repoRoot]: [...] }` 形态同构（只是键换 cwd），不引入新机制。被否决：①把草稿塞进 `LAYOUT_KEY`（会动既有 schema 与 `normalizeLayout`，且布局文档是分区清单不是输入草稿）；②放进行 Config（`railForm` 是异步/就绪态，切 Tab 卸载后来不及写）；③用 `sessionStorage` 或模块级变量（刷新/重开面板仍丢，用户要求自动保存而非仅 Tab 切换）。

**影响面**：`src/client.js` 新增 1 个常量、**5 个**纯函数与一个 core 块；不改任何既有键与读写。`clearCommitDraft` 是 `saveCommitDraft(cwd, '')` 的语义别名，供 D3 的成功分支与 smoke 直驱使用；这样「清空」只有一条实现路径（删除该 cwd 键），不会与 D2 的 `updateMessage` 写回产生两套删除逻辑。

### D2 `ChangesPanel` 初值恢复与所有 `setMessage` 入口写回

**选了什么**：

- `const [message, setMessage] = useState(() => commitDraftOf(props.cwd))`（懒初值，只在挂载时读一次，避免每次渲染读 localStorage）。`props.cwd` 来自 `Panel` 的 `const cwd = typeof scope.cwd === 'string' && scope.cwd !== '' ? scope.cwd : undefined`（`src/client.js:16869`），即**可能是 `undefined`**；`commitDraftOf` 对非字符串/空 cwd 返回 `''`，此时不恢复也不写（不伪造一个 `undefined` 键）。
- 新增 `const updateMessage = useCallback((text) => { setMessage(text); saveCommitDraft(props.cwd, text) }, [props.cwd])`（`:15213`），**必须声明在 `message` 的 `useState`（`:15212`）之后、`aiRun`（`:15341`）之前**，`aiRun`/`submit`/JSX 都是在其后定义的闭包，引用它无 TDZ 问题（不变量 12）。**所有接受明确文本的** `setMessage` 入口改走它，逐条确证共 4 个 `updateMessage` 调用点：`aiRun` 的 `updateMessage(typeof data.message === 'string' ? data.message : '')`（`:15364`）、compact 输入框 `onChange`（`:15638`）、非 compact 输入框 `onChange`（`:15659`）、`aiUndo` 按钮的 `updateMessage(aiUndo)`（`:15673`）。`submit` 的清空（`:15412`）是**函数式** `setMessage`，不在这 4 个之内，见下一条。
- `submit` 的清空保留 `setMessage((current) => (current === draft ? '' : current))` 的**函数式守卫**（防覆盖请求期间新输入），改为 `setMessage((current) => { const next = current === draft ? '' : current; saveCommitDraft(props.cwd, next); return next })`；`updateMessage` 只用于接受明确文本的入口，不能替换这个函数式更新。
- `props.cwd` 变化时（同一面板切换工作区），用 `useEffect(() => { setMessage(commitDraftOf(props.cwd)) }, [props.cwd])` 恢复到新 cwd 的值。该 effect 在首次挂载后会再跑一次并读到与懒初值相同的文本，**不会重复写 localStorage**（只读），且 `setMessage` 同值不触发重渲染。写回路径始终用当前 `props.cwd`，不回退到旧键。

**为什么**：切 Tab → 卸载 → 重新挂载时 `useState` 懒初值从 localStorage 读回，直接解决 req/1；把所有入口统一到 `updateMessage` 可避免「AI 写入/撤销后切 Tab 又丢」的半套修复。`useCallback` 与 `props.cwd` 依赖保证不变量 12（hooks 依赖数组渲染期求值，`updateMessage` 必须先声明于使用处之前）。被否决：①只在 `onChange` 里写（AI 写入/撤销的草稿不持久化）；②用 `useEffect(() => saveCommitDraft(cwd, message), [message])`（卸载时最后一帧 effect 未必跑，且会把初始恢复的旧值又写回一次）；③把 `submit` 的函数式清空也换成 `updateMessage('')`（会丢掉 `current === draft` 守卫，覆盖请求期间新输入）。

**影响面**：仅 `ChangesPanel` 的 `message` 初值、`updateMessage` 助手、一个 cwd 变化 effect 与 4 个 `updateMessage` 调用点 + 1 处函数式清空（`grep -n setMessage` 可逐个核对）；`amend`/`collapsed`/`aiUndo`/`aiNote` 等其它状态、输入框 JSX 属性、提交框 CSS 与 `commitBoxDocked` 语义全部不变。

### D3 `submit` 成功同步清草稿

**选了什么**：与 D2 是**同一处代码**、不并列两份改动：`submit` 既有成功分支的 `setMessage((current) => (current === draft ? '' : current))` 改为 D2 描述的函数式写回（内部调 `saveCommitDraft(props.cwd, next)`，空文本即删除该 cwd 键，等价于 `clearCommitDraft(props.cwd)`）；因此**不再**在 `setMessage` 之后额外调用 `clearCommitDraft`，避免同一帧两次写 localStorage。`data === undefined`（失败）分支什么都不动，草稿保留。`submit` 是 `async` 箭头函数，闭包里的 `props.cwd` 是发起提交时的 cwd；若提交期间工作区已切换，清的是发起时的键——这与「本次提交拥有的草稿」语义一致，且 `current === draft` 守卫已经在防止覆盖请求期间的新输入。`clearCommitDraft` 仍作为 core 的公开纯函数保留，供 D4 的 smoke 直驱断言钉住「删除该键」行为。

**为什么**：用户明确「提交成功后清空」，且 `submit` 原本就只在成功时清输入框；持久化草稿必须与可见输入框同生命周期，否则切 Tab 回来会看到已提交过的旧信息（易误重复提交）。被否决：在 `onCommit` 返回前就清（失败会丢草稿）；清空整个 map（会删掉其它工作区的草稿）。

**影响面**：仅 `submit` 成功分支的 `setMessage` 改为函数式写回（一行改写，无新增行）；失败语义、`confirm:true`、pathspec commit、`aiUndo`、`onChange` 全部不变。D2 与 D3 描述的是同一处行为，以 D2 的写法为准（核对项 9）。

### D4 验证与防回归

**选了什么**：`tests/smoke.mjs` 新增一组测试直驱 `commit draft core`（`new Function(core + 'return {…}')`，注入 `window`/`localStorage` mock）：空存储、合法往返（`saveCommitDraft('/ws','hello')` → `commitDraftOf('/ws')='hello'`）、空文本删除键、不同 cwd 互不串、`clearCommitDraft` 删除该键、`undefined`/空 cwd 不写、`null`/数组/非字符串值/JSON 损坏/超长文本等脏数据容错。并补接线断言：`useState(() => commitDraftOf(props.cwd))`、`const updateMessage = useCallback(` 及其在 `aiRun` 之前声明、`updateMessage(` 的 4 处调用（两处 `onChange`、`aiRun`、`aiUndo`）、`submit` 成功分支的 `setMessage((current) => { … saveCommitDraft(props.cwd, next) … })` 函数式写回（位于 `data === undefined` 的早退之后）、`[props.cwd]` 的 cwd 变化 effect、`COMMIT_DRAFT_KEY` 不与既有键重名、既有 `PANE_DEFAULTS['columns:changes']={px:290}` 与 `PANE_LIMITS` 200–640 不变、21 门词典键集不变。用 `grep -n setMessage` 复核实现后 `setMessage` 调用点数量与形态（初值声明 1 处 + cwd effect 1 处 + 函数式清空 1 处 + `updateMessage` 内部 1 处），不再有裸 `setMessage(文本)`。

**为什么 / 被否决**：`tests/smoke.mjs` 是纯文件级测试，纯函数直驱是本仓惯例；`scripts/ssr-check.mjs` 只渲染初始空态、显式不覆盖有数据的 chrome，仍按四 needle/四座位跑以抓 TDZ/词典/`t` 崩；`scripts/layout-probe.mjs` 需干净隔离实例，本轮环境不具备则如实标注未跑。既有基线失败 `tests/api.test.mjs:643` 经 `git archive HEAD` 复跑同样失败，不改、不假装通过。被否决：把 `renderToStaticMarkup` 塞进 smoke（无 react、组件在工厂闭包内无法切片直驱）；为本轮起隔离实例（越权且用户明确不用重启 dsh）。

**执行清单**：`node --check src/client.js`、`node --test tests/smoke.mjs`、`node scripts/ssr-check.mjs`（临时 `DSH_HOME` 软链 `react@18.3.1` 与 `react-dom@18.3.1_react@18.3.1`）、`npm test`、`git diff --check`；`CHANGELOG.md` 的 `## Unreleased` 追加一条。

**验收组发现的文档契约缺口（已修复，不安排后续阶段）**：`README.md` 与 `README_EN.md` 原先没有描述本轮新增的草稿自动保存行为与键名，与实现不一致；按「以实现为准修正文档」在 `README.md` 特性表补「提交信息草稿」行、`README_EN.md` 的「Also in place」段前补对应英文说明，并在 v0.38.6 smoke 测试补 4 条防漂移断言，CHANGELOG 补「文档同步」说明。**l2 债务**：本任务被门禁抬到 l2 后已写 `openspec/changes/add-commit-message-draft/` 四件套，`openspec validate add-commit-message-draft --strict --json` 输出 `passed 1 / failed 0`、全 changes `8 passed / 0 failed`。

### D5 边界、不做、风险、回退与安全

**明确不做（逐条理由）**：①宿主半/`summary`/HTTP 路由（纯客户端状态）；②`submit`/`onCommit` 宿主提交语义与 `confirm:true`（不变量 4）；③`amend`/`collapsed`/`aiUndo`/`aiNote` 等其它状态的持久化（用户只要求输入框信息）；④新增文案键/21 门词典（无新文案）；⑤既有 `PENDING_KEY`/`LAYOUT_KEY`/`PANES_KEY`/`TREE_KEY` schema 与读写（新键独立）；⑥分区模型、`UGIT_TABS`、三个 chrome、CSS/尺寸体系；⑦`UgitBody` 的渲染规则（不把 `ChangesPanel` 常驻挂载，那会破坏「历史 Tab 只显示提交图谱」的既有布局）；⑧发版/版本字段/徽章（README 两份按实现补草稿契约属文档同步，见 D4）；⑨替用户重启 `dsh web`、起隔离实例、动 `node_modules`/tarball；⑩修既有基线失败；⑪写 `AGENTS.md`。

**易误认但排除**：做成可配置开关（用户没要求，且会动 schema/词典）；把草稿按 `repoRoot` 分组（用户明确否决）；提交失败也清空（会丢草稿）；切工作区时把旧草稿带过去（按 cwd 分组天然隔离）。

**最坏后果与影响面**：草稿写错键会让切 Tab 回来仍为空（需求未解决）；漏了某个 `setMessage` 入口会让 AI 写入/撤销的草稿不持久化；`submit` 清错键会让其它工作区草稿丢失或本工作区残留旧信息。影响仅客户端半提交框输入内容与一个浏览器本地键，不影响仓库数据、index、提交、宿主服务与其它 Tab。

**回退路径**：改动集中在 `src/client.js` 的一个 core 块 + `ChangesPanel` 初值/`updateMessage`/cwd effect/4 个 `updateMessage` 调用点 + 1 处函数式清空、`tests/smoke.mjs` 一组测试、`CHANGELOG.md` 一条与两份 README 的草稿契约描述；**无数据格式迁移**（新键独立，旧 localStorage 无该键时读为 `{}`）、无已发布接口语义变更，反向 patch 即可完全回退，客户端半硬刷新生效，无需重启宿主。唯一外部可见行为是「切 Tab/刷新后草稿仍在、提交成功后清空」，正是用户要求；已写入的 `dsh-ide-git.commitDraft.v1` 是浏览器本地新增键，回退后不再被读，可留可删，不影响任何既有数据。

**安全与权限边界**：不触及认证/授权/沙箱/凭据；不新增路由、不读 `ctx` 服务、不加 git 调用、不碰 `isTrusted(req)`（不变量 5）、`confirm:true`（不变量 4）、argv 校验（不变量 3）。草稿是纯文本经 React 受控 `value` 渲染（无 `dangerouslySetInnerHTML`），不引入 XSS；`localStorage` 读写沿用既有 `try/catch` 降级，不扩大文件访问。

**已知遗留风险**：①`scripts/layout-probe.mjs` 未跑（需干净隔离实例），但本轮不改 CSS/尺寸体系，行数恒显/默认宽度由上一轮 Chrome 三档 `getBoundingClientRect()` 实测与 smoke 断言守住；②用户实例上一次已重装但本轮改动尚未打包进实例，页面仍看不到新行为，需重打 tarball → 重装 bundle → 由用户自己硬刷新；③`npm test` 的既有基线失败不修、如实标注；④草稿按 cwd 分组意味着同一工作区多会话共享一份草稿（用户选择的口径），若用户后续要求按会话隔离需再评估。

**双向追溯与独立可判断性**：req/1 → D1（键与纯函数）、D2（懒初值恢复 + `updateMessage` 写回 + cwd effect）、D4（往返/接线断言）；req/2 → D1（按 cwd 不按 repoRoot）、D3（成功清空、失败保留）；req/3 → D1（`props.cwd` 作键、明确否决全局/sessionId/repoRoot）、D2（写回与 effect 都用 `props.cwd`）；完成判据①–⑥ → D1/D2/D3/D4/D5。反向：D1 → req/1/2/3、用户两次选择题、既有 `PENDING_KEY`/`readPendingMap` 惯例、不变量 12；D2 → req/1、`UgitBody`/`UGIT_TABS` 卸载机制、不变量 12；D3 → req/2、既有 `submit` 语义；D4 → 完成判据⑤⑥、两道自检纪律；D5 → 对齐结论「明确不做」、AGENTS.md 不变量 1/3/4/5/9/10/11。无孤儿决策，五节决策均为有取舍、有代价、可独立判断的选择；实现细节（哪一行 `setMessage`、删哪个键）都留在各决策落点里，不升格为决策。D2 与 D3 描述同一处 `submit` 成功分支，**以 D2 的函数式写回为准**（核对项 9）。

**该做未表态逐条表态**：①改 `UgitBody` 让 `ChangesPanel` 常驻 → 不改（D5，会破坏历史 Tab 布局）；②持久化 amend/折叠/AI 提示状态 → 不改（用户只要求输入框信息）；③新增文案键/配置开关 → 不新增（D5）；④改 `submit` 的失败语义 → 不改、失败保留草稿（D3）；⑤改 `aiRun`/`aiUndo` 的业务行为 → 只把 `setMessage` 换 `updateMessage`，其余不动（D2）；⑥改既有 localStorage 键 schema → 不动、新键独立（D1/D5）；⑦发版/版本/README → 不动（D5）；⑧替用户重启/起隔离实例/动 `node_modules`/tarball → 不动（D5）；⑨修既有基线失败 → 不修、如实标注（D4）；⑩写 OpenSpec 产物 → 本任务被门禁抬到 l2 后已补 `add-commit-message-draft` 四件套并 `openspec validate --strict --json` 通过（交付纪律要求，不是需求扩张）；⑪刷新/重开面板是否也恢复 → **做**（`localStorage` 懒初值天然覆盖，见 D1 被否决的 `sessionStorage` 方案）。
