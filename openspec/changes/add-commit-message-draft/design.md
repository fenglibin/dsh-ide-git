# 技术决策

> 本文件是 l2 的 `record_spec(kind:'design')` 产物；完整方案与核对记录在 `docs/plans/2026-12-07-commit-draft-design.md`，`.dsh/design/<task-id>.md` 是指向它的摘要。行号仅作定位提示。

需求编号：req/1 自动保存且切 Tab 不丢、req/2 按当前工作区保存且提交成功后清空、req/3 会话 cwd 字符串作键。用户两次选择题确认工程口径与草稿生命周期。

### D1 新增 `commit draft core` 与 `COMMIT_DRAFT_KEY`

**选了什么**：`src/client.js` 的模块级纯函数区新增带 `/* ---- commit draft core ---- */` / `/* ---- end commit draft core ---- */` 成对标记的 core，含 `COMMIT_DRAFT_KEY = 'dsh-ide-git.commitDraft.v1'`、`COMMIT_DRAFT_MAX = 20000` 与五个自足纯函数：`readCommitDraftMap`（`null`/非对象/数组/JSON 损坏 → `{}`，只留字符串键+字符串值、键长 ≤2000、文本截断 20000）、`writeCommitDraftMap`（`try/catch` 整表覆盖）、`commitDraftOf(cwd)`（非字符串/空 cwd → `''`）、`saveCommitDraft(cwd, text)`（非字符串不写、空文本删键、超长截断）、`clearCommitDraft(cwd)` = `saveCommitDraft(cwd, '')` 语义别名。

**为什么**：用户要求按当前工作区保存、不按仓库分别保存、提交成功后清空；一个按 cwd 分组的表同时满足三点且与 `PENDING_KEY` 的 `{ [repoRoot]: [...] }` 形态同构（只是键换 cwd），不引入新机制。存储不可信纪律沿用 `readPendingMap`/`normalizePanes`。被否决：①塞进 `LAYOUT_KEY`（动既有 schema 与 `normalizeLayout`）；②放进行 Config（`railForm` 异步就绪态、切 Tab 卸载来不及写）；③`sessionStorage`/模块级变量（刷新仍丢）。

**影响面**：仅 `src/client.js` 新增 1 个常量、1 个上限、5 个纯函数与一个 core 块；不改任何既有键与读写。

### D2 `ChangesPanel` 初值恢复与所有 `setMessage` 入口写回

**选了什么**：`message` 改 `useState(() => commitDraftOf(props.cwd))` 懒初值；`updateMessage = useCallback((text) => { setMessage(text); saveCommitDraft(props.cwd, text) }, [props.cwd])` 声明在 `useState` 之后、`aiRun` 之前（不变量 12，无 TDZ），统一 4 个入口：`aiRun` 的 AI 写入、两处输入框 `onChange`、`aiUndo` 按钮；`useEffect(() => setMessage(commitDraftOf(props.cwd)), [props.cwd])` 在切换工作区时恢复该工作区自己的草稿（只读不写、不与懒初值重复写）。`props.cwd` 可能是 `undefined`（`Panel` 的 `scope.cwd` 兜底），`commitDraftOf` 对之返回 `''`，不伪造 `undefined` 键。

**为什么**：切 Tab → 卸载 → 重新挂载时懒初值从 localStorage 读回，直接解决 req/1；统一入口避免「AI 写入/撤销后切 Tab 又丢」的半套修复。被否决：①只在 `onChange` 里写；②`useEffect(() => saveCommitDraft(cwd, message), [message])`（卸载最后一帧未必跑、会把恢复值又写回）；③把 `submit` 的函数式清空也换成 `updateMessage('')`（丢 `current === draft` 守卫）。

**影响面**：仅 `ChangesPanel` 的 `message` 初值、`updateMessage`、cwd effect 与 4 个调用点；`amend`/`collapsed`/`aiUndo`/`aiNote` 等其它状态、输入框 JSX 属性、提交框 CSS 与 `commitBoxDocked` 语义不变。

### D3 `submit` 成功同步清草稿

**选了什么**：与 D2 是同一处代码、不并列两份改动：`submit` 既有成功分支的 `setMessage((current) => (current === draft ? '' : current))` 改为函数式写回（内部 `saveCommitDraft(props.cwd, next)`，空文本即删除该 cwd 键，等价 `clearCommitDraft`），不再额外调用 `clearCommitDraft` 造成同帧两次写；`data === undefined`（失败）什么都不动，草稿保留。`current === draft` 守卫防覆盖请求期间新输入；`submit` 闭包里的 `props.cwd` 是发起提交时的 cwd，与「本次提交拥有的草稿」语义一致。D2 与 D3 描述同一处行为，**以 D2 的写法为准**。

**为什么**：用户明确「提交成功后清空」，且 `submit` 原本就只在成功时清输入框；持久化草稿必须与可见输入框同生命周期，否则切 Tab 回来会看到已提交过的旧信息（易误重复提交）。被否决：`onCommit` 返回前就清（失败丢草稿）、清空整个 map（删掉其它工作区草稿）。

**影响面**：仅 `submit` 成功分支一行改写；失败语义、`confirm:true`、pathspec commit、`aiUndo`、`onChange` 全部不变。

### D4 验证与防回归

**选了什么**：`tests/smoke.mjs` 新增 v0.38.6 测试直驱 core（`new Function(core + 'return {…}')` 注入 `localStorage` mock）：空存储、合法往返、两 cwd 互不串、空文本删键、`clearCommitDraft`、非字符串 cwd/text 不写、损坏 JSON/数组/脏值/超长文本容错；补接线断言（懒初值、`updateMessage` 声明顺序与 4 个调用点、cwd effect、成功分支函数式写回、无裸 `setMessage`、尺寸常量、21 门词典、README/EN 文档契约）。既有 issue #35 `makeSubmit` 注入 `saveCommitDraft` 桩并补成功 `draftWrites=[{cwd:'/ws',text:''}]`、失败 `[]` 两条断言。执行 `node --check src/client.js`、`node --test tests/smoke.mjs`、`node scripts/ssr-check.mjs`（四 needle/四座位）、`npm test`、`git diff --check`；另用 `/tmp` 脚本 + `renderToStaticMarkup` 模拟卸载/重挂载与提交成功后存储变化。

**为什么 / 被否决**：`tests/smoke.mjs` 是纯文件级测试，纯函数直驱是本仓惯例；`ssr-check` 只渲染初始空态、显式不覆盖有数据的 chrome；`layout-probe` 需干净隔离实例、本轮环境不具备则如实标注未跑。既有基线失败 `tests/api.test.mjs:643` 经 `git archive HEAD` 复跑同样失败，不改、不假装通过。被否决：把 `renderToStaticMarkup` 塞进 smoke（无 react、组件在工厂闭包内无法切片直驱）。

**影响面**：`tests/smoke.mjs` 一个测试 + 既有 issue #35 断言增强、`CHANGELOG.md` 一条、两份 README 的草稿契约描述；不改探针脚本与 `package.json` scripts。

### D5 边界、不做、风险、回退与安全

**逐条表态（不做）**：宿主半/`summary`/HTTP 路由；`submit`/`onCommit` 宿主提交语义与 `confirm:true`（不变量 4）；`amend`/`collapsed`/`aiUndo`/`aiNote` 等其它状态持久化；新增文案键/21 门词典；既有 `PENDING_KEY`/`LAYOUT_KEY`/`PANES_KEY`/`TREE_KEY` schema 与读写；分区模型、`UGIT_TABS`、三个 chrome、CSS/尺寸体系；`UgitBody` 渲染规则（不常驻挂载 `ChangesPanel`，历史 Tab 仍只显示提交图谱）；发版/版本/徽章（README 两份按实现补草稿契约属文档同步，见 D4）；替用户重启/起隔离实例/动 `node_modules`；修既有基线失败；写 `AGENTS.md`。**易误认但排除**：做成可配置开关；按 `repoRoot` 分组（用户明确否决）；提交失败也清空；切工作区把旧草稿带过去。

**最坏后果与影响面**：草稿写错键会让切 Tab 回来仍为空；漏某个 `setMessage` 入口会让 AI 写入/撤销的草稿不持久化；`submit` 清错键会让其它工作区草稿丢失或本工作区残留旧信息。影响仅客户端半提交框输入内容与一个浏览器本地键，不影响仓库数据、index、提交、宿主服务与其它 Tab。**回退**：反向 patch + 客户端半硬刷新即可；无数据格式迁移（新键独立、旧 localStorage 无该键读为 `{}`）、无已发布接口语义变更。**安全**：不触及认证/授权/沙箱/凭据，不新增路由、不读 `ctx` 服务、不加 git 调用、不碰 `isTrusted(req)`（不变量 5）/`confirm:true`（不变量 4）/argv 校验（不变量 3）；草稿是 React 受控 `value` 纯文本（无 `dangerouslySetInnerHTML`），`localStorage` 读写沿用 `try/catch` 降级。**遗留风险**：`layout-probe` 未跑（本轮不改 CSS/尺寸体系，由上一轮 Chrome 三档实测与 smoke 断言守住）；用户实例上一次已重装但本轮改动尚未打包，需重打 tarball → 重装 bundle → 由用户自己硬刷新；`npm test` 既有基线失败不修；同一工作区多会话共享一份草稿（用户选择的 cwd 口径）。