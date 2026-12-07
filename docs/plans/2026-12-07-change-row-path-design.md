# 变更 / 待提交 文件行恢复「文件路径」展示（2026-12-07）

> 本文件是本轮需求的完整方案草稿；`.dsh/design/task-7128a3fd-31a8-4032-81d1-d020465d8ebe.md`（`record_design` revision 4 写入）是指向本文的摘要。
> 任务级别 **l1**，按交付纪律只需 `record_design`；`openspec/changes/` 下已有的 `update-ai-commit-input/design.md` 与 `update-pending-row-parity/design.md` 属于**前两轮**任务（见 `git status --short` 与两份 `.dsh/design/task-2c595b7e…`、`task-6b4b408a…`），本轮不新增、不修改任何 OpenSpec 产物。`record_spec(kind:'design')` 本轮未调用，故不存在第二份设计文档。
> 交付纪律要求设计先于代码，故先落本文再改 `src/client.js`。

## 0. 核对对象、需求编号与取舍

### 0.1 原始需求与对齐结论逐条映射

| 编号 | 原始诉求（任务 objective） | 对齐结论（`record_analysis` + 用户选择题） | 落实决策 |
| --- | --- | --- | --- |
| req/1 | 「变更」列表的文件列表中增加「文件路径」的展示，原来有、后来按要求不展示，现在要求展示出来；放在**文件名与变更行数中间**，字体比文件名**稍灰**一些便于区分 | 恢复 `dirName(item.path)` 目录段，位置固定在文件名与 `dig-stat-*` 之间；用 tertiary 色阶差实现「稍灰」 | **D1**（位置与两区同源）、**D2**（颜色与弹性） |
| req/2 | 拖动变更列表宽度时保持现在相同的效果，即**变更行数要求一直展示**；变更列表展示的**默认宽度与现在保持一致** | 尺寸体系一字不动；只改行内弹性分配，让统计徽标永远不被挤掉 | **D2**、**D3**（不动尺寸常量） |
| req/3 | 「待提交」也和「变更」列表一样，增加「文件路径」展示，效果与「变更」一致 | 两区已共用同一个 `ChangeRow`（本工作区 v0.38.1 既有改动），一次落地同时生效 | **D1**、**D3**（不写第二套行） |
| 澄清点 | 拖动到窄宽度时路径段与文件名如何分配空间 | 用户选择题答「**压缩路径、行数恒显（推荐）**」：文件名保持不压缩，路径可弹性收缩（省略号、可收缩到 0），统计与按钮不参与收缩；不提高最小列宽、不给路径定宽 | **D2**（收缩比例）、**D6**（备选与否决） |
| 完成判据 | 对齐结论明列六条（两区出现目录段、灰色、行数恒显、`hideDir` 清零、测试与 CHANGELOG、兼容类名不变） | 逐条落到决策与验证 | **D1–D5**、**D7**、文末「双向追溯总表」 |

原始 objective 没有 1、2、3 的字面编号，但由三个句号分隔的诉求天然构成三条；`record_analysis` 已按 req/1、req/2、req/3 编号，本设计沿用该编号，不另造条目。

### 0.2 需求歧义、矛盾、缺失与采用的解释（不静默按自己理解实现）

- **「文件路径」是完整路径还是目录段**：文件名已由 `baseName(item.path)` 单独渲染（`src/client.js:14988`），若再展示完整路径会重复文件名且浪费宽度。采用解释：**目录段 `dirName(item.path)`**（不含文件名），与 v0.37.4 之前展示的、以及提交详情文件行（`16311`）用的是同一份数据；行 `title` 仍悬停显示全路径（`14976`，重命名时为 `origPath → path`）。被排除的解释：①在文件名前重复完整路径（重复、挤压）；②只显示第一层目录（丢信息，与 `dirName` 既有语义不一致）。**理由**：用户说「原来有展示后来我要求了不展示」，指的就是 `519ca1e` 删掉的那段 `dig-row-dir`，本轮是恢复而非新造一种路径展示。
- **「字体比文件名稍灰一些」是颜色、字重还是透明度**：文件名继承 `.dig-root{color:var(--dsw-alias-label-primary)}`（`20029`）且 `.dig-row-label{font-weight:600}`（`20317`）。采用解释：**沿用 `.dig-row-sub` 的 `color:var(--dsw-alias-label-tertiary)` + `font-size:11px`**，去掉旧 `.dig-row-dir` 的 `opacity:.75` 叠加——primary → tertiary 是一级明确但不过分的色阶差，11px 也让它与 13px 文件名可区分；叠加 opacity 会在 tertiary 上再淡一层，透明主题/壁纸下几乎读不出来。被排除的解释：①只降字重（灰感不明确，且 `.dig-row-head .dig-row-label` 等已有字重覆盖会冲突）；②用 `opacity` 调灰（已证过淡，且不跟随主题 token）。**理由**：仓库既有 alias token 体系与「稍灰」的语义最贴，且不新增 CSS 变量。
- **「保持现在相同的效果」与「重新显示路径」天然争抢宽度**：当前不显示目录段时，`.dig-row-label{flex:1}` 吃掉全部空白，`flex:none` 的统计徽标与按钮永远在行尾可见。若只把 `hideDir` 改成 `false`，旧的 `.dig-row-dir{margin-left:auto}` 会抢走空白、`flex:none` 的目录段（上限 45%）会挤压统计，行数可能被 `.dig-row{overflow:hidden}` 裁掉。采用解释：**保持拖动范围/默认宽度/行数可见这三项「效果」不变，只让路径段成为可收缩项**（用户选择题已确认）。被排除的解释：①提高 `PANE_LIMITS['columns:changes'].min`（改变拖动效果，违背 req/2）；②给路径定宽（窄列时反而压文件名，用户未选）。
- **「待提交效果一致」是否要求两区行完全同构**：本工作区里待提交行已复用 `ChangeRow` 且行尾只有「移出」`dig-mini`（`15380-15391`），这不是本轮要改的差异。采用解释：**只要求路径展示效果一致**（同一个组件、同一个位置、同一个灰色样式、拖动/默认宽度同源），行尾动作与分区归属维持现状。被排除的解释：①把待提交行尾改成与变更行一样的 stage/discard（会给破坏性动作开绕过 `confirm:true` 的新入口，违反 AGENTS.md 不变量 4，且 v0.38.1 设计已明确否决）；②给待提交区单独加路径 prop（两套机制，违背「同源」）。
- **「变更行数一直展示」的兜底口径**：指 `dig-stat-add` / `dig-stat-del` / `dig-stat-mode` 三类徽标在 CSS 上**不参与收缩**，而不是「任何仓库状态都有徽标可显示」（无统计的文件本来就不渲染徽标，`statsDeferred` 骨架帧也不显示 `dig-stat-mode`，见 `15001-15005`）。采用后者作现状说明，不改这些既有渲染条件。

### 0.3 每个决策的反向追溯（无来源的决策不保留）

| 决策 | 来源（需求 / 已知约束） |
| --- | --- |
| D1 恢复目录段、两区同源 | req/1、req/3；对齐结论「两区共用 `ChangeRow`」；`519ca1e` 的恢复性质；AGENTS.md 不变量 7（三个 chrome 共用 `UgitBody`）、不变量 12（hooks 依赖数组渲染期求值） |
| D2 行内弹性与色阶 | req/1「稍灰」、req/2「行数恒显 / 默认宽度不变」、用户选择题「压缩路径、行数恒显」；既有 `.dig-row` / `.dig-row-label` / `.dig-row-sub` / `.dig-stat-*` / `.dig-mini` CSS（§1.2） |
| D3 清零 `hideDir` 旧机制 | 对齐结论完成判据④；`519ca1e` 引入该机制的唯一理由已消失；避免两套机制并存 |
| D4 验证与防回归 | 对齐结论完成判据⑤⑥；`tests/smoke.mjs` 既有断言、`scripts/ssr-check.mjs` 的四 needle/四座位、AGENTS.md「两道自检覆盖面不同」「改到有数据才出现的代码必须跑 layout-probe」；变更记录纪律 |
| D5 边界、不做、风险与回退 | 对齐结论「明确不做」；核对项 16–21；AGENTS.md 不变量 4/6/7/9/10/11/13、绝不动用户实例与重启纪律 |
| D6 备选与否决 | 核对项 7；用户选择题三个选项本身就是实质备选 |
| D7 影响面与一致性 | 核对项 8、9；AGENTS.md 变更记录纪律与目录地图 |

设计里**没有**引入需求未提到、也无文档理由的东西：不新增文案键、不新增配置字段、不新增 prop、不新增 CSS 类名、不新增宿主方法、不新增事件；D1–D7 全部由 §0.3 追回需求或既有约束。

## 1. 现状核对（设计必须与仓库现状自洽，逐个确证）

### 1.1 符号、字段、文件与所属模块（核对项 12/13）

以下均由 `grep -n` / `sed -n` 在**当前工作区**（`git status --short` 显示 `src/client.js` 有上一轮未提交改动）逐条确证，不是凭记忆：

| 名称 | 真实位置 | 作用 / 本轮是否改动 |
| --- | --- | --- |
| `src/client.js` | 单文件客户端半（AGENTS.md 不变量 1） | **唯一代码改动文件** |
| `ChangeRow` | `src/client.js:14950`，`memo(function ChangeRow(props) {...}, 比较器)` | 改目录段条件与比较器（D1/D3） |
| `dirName` / `baseName` | `src/client.js:11401` / `11395` | 纯函数，不动；目录段取 `dirName` |
| `FileTypeGlyph` | `src/client.js:12650` | 行首图标，不动 |
| `pendingRowsOf` | `src/client.js:11500`（`pending dedup core` 块内） | 待提交区真实条目来源，不动（req/3 的前提） |
| `ChangesPanel` / `entryRow` | `src/client.js:15021` / `15222` | `entryRow` 删 `hideDir` 传参（D3） |
| `changeItems` 的 `props.ugitFlat === true` 分支 | `src/client.js:15334` | 扁平列表；`ugitFlat` 还有 `visibleChangeCount`（`15146`，未变）、空态（`15559`）、该分支内的待提交分组（`15360`，未变）等用途，**保留** |
| 待提交循环 `E(ChangeRow, …)` | `src/client.js:15380-15391`（`pendingRowsOf` 循环始于 `15375`） | 删 `hideDir` 传参（D3），其余同源 |
| `UgitBody` / `E(ChangesPanel, { … ugitFlat: true })` | `src/client.js:14360` / `19210-19212` | 三个 chrome 共用同一 `ChangesPanel`；不动 |
| `UGIT_TABS` / `UGIT_TAB_IDS` / `LAYOUT_KEY` | `src/client.js:11180` / `11191` / `11143` | 分区模型与布局文档；不动 |
| `PANES_KEY` / `paneGeometry` / `PANE_DEFAULTS` / `PANE_LIMITS` / `paneStyle` | `src/client.js:10920` / `11045` / `10956` / `10943` / `16875` | 尺寸与拖动体系；**一字不动**（D2 的前提） |
| `PENDING_KEY` / `readPendingMap` | `src/client.js:11147` / `11148` | 待提交区标记集合；不动 |
| `CSS` 数组 / `apply(ctx)` 的 `style.textContent = CSS` | `src/client.js:20028` / `22202-22203` | 本轮改其中 2–3 条字符串；装载机制不动 |
| `.dig-row` / `.dig-row-label` / `.dig-row-sub` / `.dig-row-dir` / `.dig-row-file` | `src/client.js:20286` / `20317` / `20320` / 已删除的 `20321` / `20439` | D2 改 `.dig-row-label`、`.dig-row-sub`、`.dig-row-dir` 三条 |
| `.dig-stat-add/del/mode` / `.dig-mini` | `src/client.js:20446-20450` | 保持 `flex:none`（行数恒显） |
| `.dig-pane-changes{width:290px}` | `src/client.js:20156` | 默认宽度；不动 |
| `tests/smoke.mjs` / `scripts/ssr-check.mjs` / `scripts/layout-probe.mjs` / `CHANGELOG.md` | 目录地图 | D4 改 smoke 断言、CHANGELOG；跑自检 |
| `tests/api.test.mjs:585` `pull defaults to merge …` | 既有基线失败用例 | **不在 647 行**（上几轮 CHANGELOG 里的 `:647` 是旧行号）；本轮不动、如实标注 |

### 1.2 既有 CSS 与行内顺序（核对项 12/13）

本节分「改前（基线 HEAD）」与「实现后（当前工作区）」两栏，避免把方案写成现状、或把现状写成方案。行号以**当前工作区**为准；改前行号由 `git show HEAD:src/client.js` 换算（本轮四组 hunk 净删 3 行，CSS 段偏移 3 行）。

| 规则 | 改前（基线） | 实现后（当前） | 本轮 |
| --- | --- | --- | --- |
| `.dig-row` | `gap:5px;white-space:nowrap;overflow:hidden`（`20289`） | 同左（`20286`） | 不动 |
| `.dig-row-file` | `gap:6px;height:20px`（`20443`） | 同左（`20439`） | 不动 |
| `.dig-row-label` | `flex:1;min-width:0;font-weight:600`（`20320`） | `flex:1 1 auto;min-width:0;font-weight:600`（`20317`） | **D2 改** |
| `.dig-row-sub` | `flex:none;max-width:45%` + tertiary/11px/省略号（`20323`） | `flex:0 1 auto;min-width:0;max-width:45%` + tertiary/11px/省略号（`20320`） | **D2 改** |
| `.dig-row-dir` | `margin-left:auto;opacity:.75`（`20324`） | **整条删除** | **D2 改** |
| `.dig-stat-add/del/mode` / `.dig-mini` | 全部 `flex:none`（`20450-20454`） | 全部 `flex:none`（`20446-20450`） | 不动（行数恒显的前提） |

- `ChangeRow` 行内顺序（`14984-15018`，未变）：`FileTypeGlyph` → `dig-file-status-*` → `dig-row-label` → 目录段 → `dig-stat-add` / `dig-stat-del` / `dig-stat-mode` → stage/unstage `dig-mini` → discard `dig-mini`（待提交时 `pendingActions` 只给「移出」`dig-mini`）。**目录段天然就在文件名与变更行数中间**，D1 只需恢复渲染条件。
- `.dig-row-sub .dig-row-dir` 的另一处使用：`16311`（提交详情文件行，位于 `dig-row-label` 与 `dig-stat-*` 之间）。**它也会吃到 D2 的 CSS 变化**，见 D2 影响面。
- 改前 `ChangeRow` 的目录段条件是 `(props.hideDir === true || depth >= 0) ? null : …`（`git show HEAD:src/client.js` 的 `14992` 一带）；实现后是 `depth >= 0 ? null : …`（`14994`）。`hideDir` 的另外三处痕迹（memo 比较器、`entryRow`、待提交行）均已清零，见 D3。

### 1.3 已知能力缺口与「假设能力已具备」的排查（核对项 14）

| 设计假设 | 实际情况（已确证） | 方案如何绕开 / 补齐 |
| --- | --- | --- |
| 可以用 `renderToStaticMarkup` 直驱 `ChangeRow` 拿 HTML 验证顺序（上一版 D4 这么写） | `tests/smoke.mjs` **没有任何** `react` / `renderToStaticMarkup` / `createElement` 引入（文件头注释明确「file-level only: no Cordis runtime, no browser」）；`scripts/ssr-check.mjs` 才具备 `react` + `react-dom/server` 解析（`13-40` 行），但它只渲染**初始空态**（`86` 行四 needle `dig-root/dig-topbar/dig-shell/dig-empty`），显式不覆盖变更/历史等有数据才出现的 chrome（AGENTS.md 两道自检纪律）。`ChangeRow` 是 `src/client.js` 工厂闭包内的 `memo` 组件，依赖同闭包 `E`/`Icon`/`FileTypeGlyph`/`dirName`/`baseName`/`t`，**在 `tests/smoke.mjs` 的纯文件级测试里**无法单独 `new Function` 切片直驱 | **D4 不把组件级渲染安排进 smoke**。改为：①`tests/smoke.mjs` 用既有的正则/切片惯例钉住源码接线（顺序、CSS、`PANE_*` 常量、两区同源），②`scripts/ssr-check.mjs` 按既有四座位跑（能抓 TDZ/词典/`t` 崩），③`scripts/layout-probe.mjs` 需隔离实例、本轮环境不具备则如实标注未跑。**验收证据补充（已真实执行，不安排为后续阶段工作）**：用临时 `/tmp` 脚本加载真实 factory 取注入 CSS、从源码切片出 `ChangeRow` 定义并注入 `E`/`memo`/`dirName`/`baseName`/`Icon`/`FileTypeGlyph` 依赖后，用发布版 checkout 的 `react@18.3.1` + `react-dom@18.3.1_react@18.3.1` 的 `renderToStaticMarkup` 真渲染两区 HTML，并用 Playwright 1.61.1 + Chrome 的 `getBoundingClientRect()` 实测 200/290/640px 三档与 computed color；这不新增第二个 client entry、不改 ssr-check 的探针契约、不进仓库 |
| `.dig-row-sub` 的 `flex:none` 可以靠 `.dig-row-dir{flex:0 1 auto}` 覆盖 | 两条规则同在 `CSS` 数组、同一特异性（各一个类名），**后出现者胜**：`.dig-row-sub`（`20317`）在 `.dig-row-dir`（实现后已整条删除；改前 `20321`）之前，所以 `.dig-row-dir` 写在后面确实覆盖 `flex`；但 `ssr-check`/浏览器里 CSS 字符串由 `].concat(LANE_TRACE_RULES).join('\n')`（`20780`）后追加，`LANE_TRACE_RULES`（`20014-20026`）里只有 `.dig-graph` / `.dig-spin` / `@keyframes` 三条，没有 `dig-row` 规则 | D2 明确**改 `.dig-row-sub` 本身**为 `flex:0 1 auto;min-width:0`，并**整条删除 `.dig-row-dir`**，不依赖覆盖顺序、不留第二套 flex 来源（核对项 9） |
| `--dsw-alias-label-tertiary` / `--dsw-alias-label-primary` 在透明主题下可用 | `.dig-root`（`20029`）、`.dig-card-desc`（`20095`）、`.dig-row-sub`（`20317`）等大量既有规则直接用这两个 token，无需回退链 | 直接沿用，不新增变量、不补 fallback |
| `dirName('a.txt')` 返回空串时路径段会消失 | `dirName`（`11401-11405`）：`lastIndexOf('/') < 0` 返回 `''` | 渲染一个 0 宽空 `span`，无可见噪声；与 v0.37.4 之前一致，不加条件隐藏 |
| `depth >= 0` 的目录分组模式仍隐藏目录段 | `14994` 的旧规则：`depth >= 0` 时目录段为 `null`（文件夹头已命名目录，重复会退化成平铺列表，v0.18.5 注释） | **保留**该规则；本轮只删 `hideDir` 分支。目录分组模式（`groupBy`）不改变显示，避免超出 req/1 的范围 |

### 1.4 仓库既有约定核对（核对项 15）

- 不变量 1：`window.__ModuleLoader__.load({ id, factory })` 包装、只 require `react` 基线模块 —— 本轮只改 CSS 字符串与 JSX 条件，不新增 require / 不新增 client entry。
- 不变量 7：`UGIT_TABS` / `UGIT_AFFIX_SPECS` 是唯一权威表、三个 chrome 共用 `UgitBody`、兼容类名 `dig-body-columns|stack|compact` / `.dig-pane-*` / `[data-pane]` 保留 —— 本轮不动任何分区表与 chrome 判定，`.dig-pane-changes` 等类名原样。
- 不变量 10：文案入口 `const t = (key) => …`、21 门词典键集一致 —— **本轮不新增文案键**（路径是数据，不是文案），词典零改动；不改 `t` 的签名。
- 不变量 12：hooks 依赖数组渲染期求值 —— `ChangeRow` 的 `memo` 比较器不是 hooks 依赖数组，但删 `hideDir` 比较项必须同步删两处传参，否则比较器与 props 不一致；`ssr-check` 真渲染一次 Tab 能抓 TDZ 类回归。
- 不变量 13：浮层面板内定位 —— 本轮不碰浮层。
- 不变量 4：破坏性操作 `confirm: true` —— 本轮不新增/不改任何动作按钮。
- 不变量 9：`package.json` 与 `dsh.plugin.json` 版本一致（当前均 `0.36.0`）—— 本轮不发版、不改版本字段。
- 不变量 11：挂载只走 `dsh.profile.bundles` —— 本轮不动 profile、tarball、`node_modules`。
- 依赖注入 / 事件声明 / 错误处理 / 边界校验：本轮不新增服务、不读 `ctx` 属性、不新增事件、不新增宿主路由、不改任何校验，故无冲突面。
- 文档同步：AGENTS.md「变更记录纪律」要求所有修复/复现/验证记录写进 `CHANGELOG.md` 的 `## Unreleased`（当前已有两条 12-07 条目，见 `head -8 CHANGELOG.md`）；本轮追加一条，`AGENTS.md` 本身不动。
- 同名符号 / 已占用配置键 / 已注册事件类型：不新增任何符号名、不新增 `localStorage` 键（沿用既有 `PANES_KEY` / `LAYOUT_KEY` / `PENDING_KEY`，且**不改它们的 schema**），无冲突。

### D1 — 恢复目录段，两区共用同一落点

**选了什么**：把 `src/client.js:14994`（当前实现后行号，下同） 的目录段条件从
`(props.hideDir === true || depth >= 0) ? null : E('span', …)`
改回 `depth >= 0 ? null : E('span', { className: 'dig-row-sub dig-row-dir' }, item.path.slice(-1) === '/' ? '' : dirName(item.path))`。

**为什么**：用户明确说「原来有展示后来我要求了不展示，现在要求将其展示出来」；`519ca1e` 正是加 `hideDir` 把这段去掉的提交。恢复条件而不是新增渲染点，能同时满足 req/1 的「放在文件名与变更行数中间」（JSX 顺序天然如此）、req/1 的「稍灰」（`dig-row-sub` 的 tertiary 色，D2 调整）与 req/3 的「效果一致」（待提交行已复用 `ChangeRow`，`pendingRowsOf` 提供真实 `item.path`）。被否决的备选见 D6。

**具体落点与行为变化**：
- 包/文件：`dsh-ide-git` / `src/client.js`，符号 `ChangeRow`（`14950`），只改 `14994` 一行与其上方注释。
- 变更行：`UgitBody → ChangesPanel`（`19207-19212` 传 `ugitFlat: true`）→ `changeItems` 的 `props.ugitFlat === true` 分支（`15331`）→ `visibleFlatRowsOf` → `entryRow`（`15222`，`depth:-1`）→ `ChangeRow`：目录段从「不渲染」变「渲染 `dirName(item.path)`」。
- 待提交行：`changeItems` 的 `pendingRowsOf(...)` 循环（`15375`）→ `E(ChangeRow, { depth:-1, rowClass:'dig-row-pending', pendingActions:true, … })`（`15380`）：同样从「不渲染」变「渲染」，无需给待提交区加任何 prop / 分支 / JSX。
- 目录分组模式（`depth >= 0`，`entryRow` 的 `15273/15301/15321` 调用点）：**行为不变**，仍不显示目录段（文件夹头已命名目录）。
- 提交详情文件行（`16311`）：JSX 不动，只吃 D2 的 CSS 变化。
- 忽略目录行（`item.path.slice(-1) === '/'`，如 `dist/`）：目录段内容为空串，与既有语义一致。
- 重命名行：`title` 仍是 `origPath → path`（`14976`，未变），目录段取新路径 `item.path`，与 v0.37.4 之前一致。

**影响面**：仅客户端半 `src/client.js` 的一个渲染条件；宿主半、21 门词典、`PENDING_KEY`/`LAYOUT_KEY`/`PANES_KEY` schema、右键/选中/双击/撤回/提交语义、三个 chrome 与 `UgitBody` 分区全部不变。

### D2 — 行内弹性模型：路径可压、行数恒显、色阶明确

**选了什么**（三条 CSS 字符串，位置见 §1.1）：
1. `.dig-row-label`（`20317`）：`flex:1` → `flex:1 1 auto`（保留 `min-width:0` / `overflow:hidden` / `text-overflow:ellipsis` / `font-weight:600`）。等于现有弹性值，显式写出是为让「唯一弹性项」在文档上可核验。
2. `.dig-row-sub`（`20317`）：`flex:none` → `flex:0 1 auto;min-width:0`（保留 tertiary 色 / `font-size:11px` / `max-width:45%` / `overflow:hidden` / `text-overflow:ellipsis`）。
3. `.dig-row-dir`（实现后已整条删除；改前 `20321`）：`margin-left:auto;opacity:.75` → **整条删除**，目录段与文件名之间的色阶差由 `.dig-row-sub` 的 `color:var(--dsw-alias-label-tertiary)` 承载；`max-width:45%` 已由 `.dig-row-sub` 提供，不重复声明。

**为什么这么选**：
- 当前「行数恒显」的实现基础是 `.dig-row-label{flex:1}` 吃掉空白 + 统计/按钮 `flex:none` 不参与收缩（§1.2）。重新显示目录段后，若沿用 `.dig-row-dir{margin-left:auto}` + `.dig-row-sub{flex:none}`，路径段会抢空白并把 `flex:none` 的固定宽度塞进 290px（甚至 200px）的列里，`.dig-row{overflow:hidden}` 会先裁掉行尾的统计/按钮。改成 `flex:0 1 auto;min-width:0` 后，路径成为**可收缩项**（下限 0，过长由既有省略号截断），统计/按钮仍是 `flex:none`，行数在 200–640px 全程保底可见——这正是用户选择题「压缩路径、行数恒显」。
- **收缩比例的取舍（必须写明，否则实现会挑错）**：CSS flex 的负自由空间按 `flex-shrink × flex-base-size` 分摊。文件名 `flex:1 1 auto` 与路径 `flex:0 1 auto` 的 shrink 都是 1，因此两者**按内容宽度等比**让位；文件名通常短、路径通常长，路径会先明显收缩，在极窄列下两者都接近 0 宽。这是用户选项明确接受的代价（「拖到最窄时路径会几乎不可见，但行数一定在」）。备选「文件名 `flex-shrink:0` 保证文件名不压」被否决：`flex-shrink:0` 会让文件名以内容宽度撑开并**挤掉 `flex:none` 的统计**，直接违背 req/2；这里的「文件名保持不压缩」指**不主动给它固定压扁规则、由它弹性占主**，不是数学上的不可收缩。
- 去掉 `opacity:.75`：文件名是 `label-primary` + 600 字重 + 13px，路径是 `label-tertiary` + 11px，色阶差已明确；再叠 `.75` 会在 tertiary 上淡一层，透明主题/壁纸下读不出来（§0.2）。不新增 token、不新增类名。
- `max-width:45%` 沿用既有值：宽列时路径不会把文件名压没；`.dig-row-sub` 的注释「Inline tracking target (issue #18): flex:none so it never starves the label」需同步改成新的弹性语义（注释也是本轮要写的文档，按开发者规则用中文散文）。

**具体落点与行为变化**：
- 文件：`src/client.js` 的 `CSS` 数组（`20028` 起）中 `20317` / `20320` / 已删除的 `20321` 三条字符串；`apply(ctx)` 把它们 `join('\n')` 后写进 `<style data-dsh-ide-git>`（`22202-22203`），**装载机制不变**。
- 影响面A（本轮目标）：`ChangeRow` 的变更行与待提交行，`dig-row-label` / `dig-row-dir` / `dig-stat-*` / `dig-mini` 的横向分配与颜色。
- 影响面B（同源连带）：`16301-16315` 的**提交详情文件行**也用 `dig-row-label` + `dig-row-sub dig-row-dir` + `dig-stat-*`，会一并吃到「路径可收缩 + 去掉 opacity」；它同样在 `.dig-row` 内、同样有 `flex:none` 的统计徽标，语义一致且更利于窄详情栏，属于可接受的同源变化，**不改它的 JSX**。
- 影响面C（不受影响）：`14599` 的分支树行只用 `dig-row-label`（无 `dig-row-sub/dig-row-dir`），`flex:1` → `flex:1 1 auto` 等价；`.dig-row-remote/.dig-row-tag/.dig-row-head` 对 `dig-row-label` 的颜色/字重覆盖（`20313-20315`）不受影响；`.dig-row-sub` 的其它渲染点只有 `14994` 与 `16311`（`grep -n` 确证），不存在「inline tracking target」的运行中使用者——那条注释是 v0.21.2 移除分支行 `→ upstream` 后遗留的描述。
- **不变**：`gap`（`dig-row` 5px / `dig-row-file` 6px）、`height:20px`、`white-space:nowrap`、`overflow:hidden`、统计与按钮的 `flex:none`、`PANE_*` 常量、`paneStyle`、`.dig-pane-changes{width:290px}`、`PANES_KEY` 比例记忆。

**与 D1/D3 的一致性**：D1 恢复的是同一个 `dig-row-sub dig-row-dir` 类名，D2 调的也是它；D3 删掉 `hideDir` 后不会再有「隐藏/显示」两套分支。三者无冲突（核对项 9）。

### D3 — 清零 `hideDir` 旧机制，尺寸体系一字不动

**选了什么**：删除 `hideDir` 的全部四处痕迹，并**显式声明**尺寸/分区/配置体系不动。
- `src/client.js:14994`（当前实现后行号，下同）：条件改为 `depth >= 0 ? null : …`（D1 已含）。
- `src/client.js:15019`（未变）：`ChangeRow` 的 `memo` 手写比较器删 `prev.hideDir === next.hideDir`。
- `src/client.js:15222-15225`：`entryRow` 删注释与 `hideDir: props.ugitFlat === true`。
- `src/client.js:15382`：待提交行删 `hideDir: props.ugitFlat === true`。

**为什么**：`hideDir` 是 `519ca1e`（v0.37.4）为「不显示」引入的开关，唯一调用方都传 `props.ugitFlat === true`（`UgitBody` 的 `ChangesPanel` 恒为 `ugitFlat:true`），恢复展示后它成了永不生效、却仍占比较器与传参的死参数；留着会让后来者以为存在「可配置隐藏路径」的能力，与对齐结论完成判据④「旧机制彻底清零、避免两套机制并存」冲突。**`ugitFlat` 本身保留**：`visibleChangeCount`（`15146`，未变）、空态（`15559`）、扁平列表构造（`15331`）、待提交分组（`15360`，未变）都依赖它；`depth >= 0` 的目录分组规则也保留（D1 影响面已说明）。

**显式不动的清单（req/2 的落点，逐项可核验）**：
`PANE_CHROME_KEYS`（`10926`，未变）、`PANE_HEIGHT_CHROME`（`10938`，未变）、`PANE_LIMITS`（`10943`，含 `'columns:changes': { min: 200, max: 640 }`）、`PANE_DEFAULTS`（`10956`，含 `'columns:changes': { px: 290 }`）、`PANE_MAIN_MIN_W` / `PANE_MAIN_FLOOR_PX` / `PANE_GUTTER_PX` / `PANE_BODY_GUTTERS`（`10965-10979`）、`paneGeometry`（`11045`）、`readPanes`/`writePanes`/`PANES_KEY`（`11123-11134`，未变）、`paneStyle`（`16875`）、`.dig-pane-changes{width:290px}`（`20156`）、`UGIT_TABS`/`UGIT_TAB_IDS`/`LAYOUT_KEY`/`normalizeLayout`（`11180` / `11191` / `11143` / `11196`）全部不变。因此默认宽度 290px、拖动范围 200–640px、比例记忆与 clamp 行为逐字保持，用户「拖动变更列表宽度时保持现在相同的效果」与「默认宽度与现在保持一致」成立。

### D4 — 验证与防回归（含被否决的验证手段）

**选了什么**：
1. `node --check src/client.js`；`node --test tests/smoke.mjs`；`node scripts/ssr-check.mjs`；`npm test`（脚本见 `package.json` 的 `scripts.test`：`node --test tests/smoke.mjs tests/api.test.mjs tests/graph.test.mjs tests/repos.test.mjs tests/date-format.test.mjs`）；`git diff --check`。
2. `tests/smoke.mjs` 把 `2865-2875` 的 v0.37.4 测试 `'flat change rows hide the directory segment (v0.37.4)'` **诚实改写**为「恢复展示」等价断言（不保留自相矛盾的旧断言、也不新增第二个测试文件），并补：
   - 目录段无条件渲染且位于 `dig-row-label` 与 `dig-stat-add` 之间；`hideDir` 在 `src/client.js` 全清零（条件、比较器、两处传参）；
   - `.dig-row-sub` 为 `flex:0 1 auto;min-width:0`、`.dig-row-dir` 不含 `margin-left:auto` / `opacity:.75`；`.dig-stat-add/del/mode` 与 `.dig-mini` 仍 `flex:none`；`.dig-row-label` 为 `flex:1 1 auto;min-width:0`；
   - `PANE_DEFAULTS['columns:changes']` / `PANE_LIMITS['columns:changes']` / `.dig-pane-changes{width:290px}` 与现状逐字相同（可用 `new Function` 切片 `paneGeometry`/常量块的既有惯例，见 `tests/smoke.mjs:1075`、`:1255`、`:3077`）；
   - 待提交行仍复用 `E(ChangeRow, …)` 且没有手写 `dig-row-dir` / 手写 `baseName(path)` 行（守住 req/3 的同源）。
3. 改 `src/client.js` 中 `.dig-row-sub` 上方那条英文既有注释的散文为准确的新语义（按开发者规则用中文；不改标识符/类名）。
4. `CHANGELOG.md` 的 `## Unreleased` 追加一条：本轮改动、验证结果、既有基线失败、`layout-probe` 未跑的如实标注。

**为什么这么选 / 被否决的验证手段**：
- 上一层 D4 曾写「用 `renderToStaticMarkup` 真渲染一次 `ChangeRow`（变更行与待提交行各一条）」——**否决并删除**：`tests/smoke.mjs` 是纯文件级测试、无 react 引入（§1.3 已确证），`ChangeRow` 是工厂闭包内组件、依赖同闭包 `E`/`Icon`/`FileTypeGlyph`，无法切片直驱；`scripts/ssr-check.mjs` 虽有 `react-dom/server`，但只渲染初始空态、显式不覆盖有数据的 chrome。改为三者组合：源码断言（钉接线）+ `ssr-check`（抓 TDZ/词典/`t` 崩）+ 真机探针（见下条）。
- `scripts/layout-probe.mjs`：**应跑但本轮环境不具备干净隔离实例**（AGENTS.md 要求独立 `DSH_HOME` + 端口 3099 + 发布版 CLI，且「绝不替用户重启他的实例」；脚本头部用法 `node scripts/layout-probe.mjs "http://127.0.0.1:3099/?token=…" [out-dir]`）。如实标注未跑，**不安排为后续阶段工作**；`scripts/panes-probe.mjs` / `scripts/selection-probe.mjs` / `scripts/dock-probe.mjs` 等既有探针脚本本轮**既不自动执行、也不修改**，只保证它们的既有断言（如 `scripts/panes-probe.mjs:162` 的 `pick('.dig-pane-changes', '.dig-pane-changes-stack')`）不因本次改动而失效。若用户后续自备干净实例，可用上述命令确认 200px 极限下 `.dig-stat-add` 的 `getBoundingClientRect().right <= .dig-row` 右边界。
- `scripts/ssr-check.mjs` 的**四 needle**（`dig-root`/`dig-topbar`/`dig-shell`/`dig-empty`，`:86`）与**四座位**（better-sidebar Tab、workspace-less、native right-sidebar、native preview，`:90/:94/:168/:171`）保持不变，不加新 needle——加了也测不到有数据的行。
- 既有基线失败：`tests/api.test.mjs:585` `'pull defaults to merge and names the push/pull failures users hit (v0.24.0)'`（前几轮 CHANGELOG 记作 `:647`，是旧行号）经改动前基线复跑同样失败，与本轮纯客户端改动无关；不改它、不假装通过。

**影响面**：`tests/smoke.mjs` 一个测试的改写与若干断言、`CHANGELOG.md` 一条、`src/client.js` 一条注释；不改 `package.json` scripts、不改任何探针脚本。

### D5 — 边界、风险、回退与安全（逐条表态）

### 6.1 本次明确不做（核对项 16）

| 不做的事 | 理由 |
| --- | --- |
| 不改 `PANE_DEFAULTS` / `PANE_LIMITS` / `PANES_KEY` / `paneGeometry` / `paneStyle` / `.dig-pane-changes{width:290px}` | req/2 要求默认宽度与拖动效果与现在一致 |
| 不改 `UGIT_TABS` / `UGIT_TAB_IDS` / `LAYOUT_KEY` / `normalizeLayout` / 三个 chrome 判定 / `UgitBody` | 不变量 7：分区清单与 chrome 由唯一权威表驱动；本轮是行内渲染，不是布局 |
| 不提高 `columns:changes` 的 `min`（200） | 用户选择题排除了「提高最小拖动宽度」；会改变拖动效果 |
| 不给路径段固定像素宽度 | 用户选择题排除了「路径定宽、行数恒显」；窄列时反而压文件名 |
| 不新增文案键 / 不改 21 门词典（ZH / EN / 19 门 `LOCALES`） | 路径是数据（`dirName`），不是文案；不变量 10 要求键集逐门一致，零改动最稳 |
| 不改宿主半（`src/index.js` / `src/host/*.js`）、不新增宿主路由、不新增 `WRITE_METHODS` 条目 | 不涉及仓库读写、无并发写窗口（不变量 16）、无信任围栏新面（不变量 5） |
| 不改 `t` 签名、不新增 `ctx` 服务读取 / `inject` 声明 / 事件 | 不变量 10 与「cordis ctx 属性直读必须先 inject 声明」纪律；本轮无服务端交互 |
| 不改右键菜单 / 选中 / 双击 / 撤回 / 提交 / `confirm:true` 链路 | 不变量 4；v0.38.1 已定的行尾动作差异不在本轮范围 |
| 不改 `PENDING_KEY`（`dsh-ide-git.pending.v1`）/ `LAYOUT_KEY`（`dsh-ide-git.layout.v2`）/ `PANES_KEY`（`dsh-ide-git.panes.v1`）的 schema 与读写 | 无用户数据迁移；不引入新键或新字段 |
| 不发版、不改 `package.json` / `dsh.plugin.json` 版本（当前 0.36.0）、不挂徽章、不动 README | 变更记录纪律；本轮只改代码与 CHANGELOG |
| 不替用户重启 `dsh web`、不起隔离实例、不动 `/Users/fenglibin/.dsh-official/profiles/web/node_modules/` 与 `.pack/*.tgz` | AGENTS.md 明确纪律；客户端半改动由用户自己硬刷新即可 |
| 不写 OpenSpec 产物、不改 `AGENTS.md` | 本轮 l1 只需 `record_design`；规则文件不放变更记录 |

### 6.2 容易被当作本轮范围、但显式排除的事（核对项 17）

- 「既然改路径展示，顺便加一个『显示/隐藏路径』设置项」——**不做**：用户本次明确要求展示，`hideDir` 旧机制反而要清零；新增配置字段会动 `LAYOUT_KEY` schema 与 21 门词典，属擅自扩张。
- 「既然改 CSS，顺便统一分支树/历史行的 `.dig-row-label` 字重或颜色」——**不做**：`20316-20318` 的既有覆盖有各自语义，本轮只让 `flex:1` → `flex:1 1 auto` 等价改写，不碰颜色/字重。
- 「既然待提交要一致，顺便把行尾按钮也改成和变更行一样」——**不做**：违反不变量 4，且 §0.2 已排除。
- 「既然行数要恒显，顺便改 `statsDeferred` 骨架帧或权限徽标逻辑」——**不做**：`15001-15005` 的两阶段加载语义与「刷新不闪权限」是既有行为。
- 「既然改到有数据才出现的代码，本轮就顺手起一个隔离实例跑 layout-probe」——**不做**：环境不具备干净实例（§1.3）；如实标注为遗留风险，不代劳重启、不新起占用端口的进程。
- 「既然改 CSS，顺便修 `tests/api.test.mjs:585` 的既有基线失败」——**不做**：与本轮无关，改动前基线复跑同样失败。

### 6.3 最坏后果、影响范围与回退（核对项 18/19）

- **最坏后果**：CSS 弹性写错（例如给 `dig-row-dir` 留 `flex:none` 或给文件名 `flex-shrink:0`）会让 `dig-stat-*` 在窄列被 `.dig-row{overflow:hidden}` 裁掉，用户立刻看不到变更行数；或 JSX 条件写错导致目录段出现在统计之后 / 两区不一致。影响范围**仅客户端半面板内的文件行渲染**：better-sidebar 的错误边界会吞掉整块 `.dig-root`（AGENTS.md 记载的 `t is not a function` 首屏崩同款风险），最坏是 Git 面板打不开，但不影响会话、不影响仓库数据、不影响宿主服务。
- **不会波及**：git 仓库内容、index、分支、提交、`PENDING_KEY`/`PANES_KEY`/`LAYOUT_KEY` 里已存的用户数据、宿主半路由与权限围栏、其它 Tab / 面板。
- **回退路径**：改动集中在 `src/client.js` 的四处 JSX/比较器/传参 + 三条 CSS 字符串，`tests/smoke.mjs` 一个测试，`CHANGELOG.md` 一条；**无数据格式迁移、无已发布接口语义变更、无持久化写入**，`git checkout -- src/client.js tests/smoke.mjs CHANGELOG.md` 或反向 patch 即可完全回退，客户端半硬刷新页面生效，无需重启宿主、无需清理 localStorage。
- **外部可见行为**：有——「变更」与「待提交」行重新出现灰色的目录段，且窄列时文件名/路径会收缩。这是用户明确要求恢复的展示，不是意外副作用；在 CHANGELOG 明列即可。无版本号变更、无 npm 发布动作，因此不涉及已发布版本语义。
- **不可逆部分**：无。

### 6.4 安全与权限边界（核对项 20）

本轮**不触及**认证、授权、沙箱、文件访问、凭据处理：不改宿主半、不新增 HTTP 路由、不读 `ctx` 服务、不加 `git` 调用、不碰 `isTrusted(req)`（不变量 5）、不碰 `confirm:true` 破坏性守卫（不变量 4）、不碰 argv 校验（不变量 3）。唯一涉及的浏览器侧能力是 `dirName(item.path)` 对既有 `summary.changes` 数据做纯字符串切分并渲染为文本（`E('span', …, dirName(...))` 是 React 文本子节点，不是 `dangerouslySetInnerHTML`），因此**不引入 XSS 面、不扩大文件访问**：`item.path` 仍由宿主既有 `read.js` 的仓库围栏产出，本轮只是把已经存在于行 `title` 里的同一字符串显示出来。既有不变式保持：客户端半只 require `react` 基线模块（不变量 1）、`window.__ModuleLoader__.load` 包装不变、CSS 仍由 `apply(ctx)` 的 `<style data-dsh-ide-git>` 注入（不新增外部资源）。

### 6.5 已知遗留风险与建议（核对项 21，不留白）

| 风险 | 影响 | 建议 |
| --- | --- | --- |
| `scripts/layout-probe.mjs` 未跑（需干净隔离实例 + 发布版 CLI + 端口 3099，AGENTS.md 纪律） | 没有**整个 `dsh web` 实例**带真数据的面板渲染与 pageerror 捕获；`ssr-check` 显式不覆盖有数据的 chrome。但「行数恒显」并非只有 CSS 推理：验收组已用真实注入 CSS + Chrome 的 `getBoundingClientRect()` 实测 200/290/640px 三档（`+42`/`-7` 全部 `visible:true`），以及 0/1/120/199/641/2000px 六档边界，§D4 与 §1.3 记有命令与输出 | 用户自备干净实例时按 `node scripts/layout-probe.mjs "http://127.0.0.1:3099/?token=…" [out-dir]` 跑；重点看 `.dig-stat-add` 是否仍在 `.dig-row` 内与 pageerror 是否为空。若被裁，按 D2 收紧 `.dig-row-sub` 的 `max-width`（当前 45%）而不是改 `PANE_LIMITS` |
| CSS 收缩比例是「文件名与路径等比让位」，极窄列下文件名也可能明显截断 | 用户已接受「压缩路径、行数恒显」的代价；但长文件名 + 长路径同时出现时两者都可能只剩省略号 | 同上真机确认；本轮不引入「文件名优先」的额外规则，避免 §0.2 已否决的 `flex-shrink:0` 回归 |
| 用户实例装载的是 11-26 的旧 tarball（`docs/plans/2026-12-07-pending-row-parity-design.md` §1 的证据链），本轮改动同样不会自动出现在他的实例上 | 用户在页面上可能看不到本次改动，误以为没实现 | 收尾明确告知：重打 tarball → 重装 bundle → **由用户自己**硬刷新页面（客户端半改动无需重启宿主）；不代劳 |
| `tests/api.test.mjs:585` 既有基线失败 | `npm test` 不会全绿 | 如实标注「改动前基线复跑同样失败、与本轮无关」，不修、不隐瞒 |

### D6 — 被否决的备选与否决原因（核对项 7）

| 备选 | 来源 | 否决原因 |
| --- | --- | --- |
| **只把 `hideDir` 改成 `false`，保留旧 CSS** | 最省事的「恢复」做法 | `margin-left:auto` + `flex:none` 的路径段会抢空白、挤压 `flex:none` 的统计，窄列行数可能被 `overflow:hidden` 裁掉，直接违背 req/2（§0.2） |
| **给路径段固定像素宽度（如 90px），行数恒显**（用户选择题第 2 项） | 用户选项 | 用户未选；窄列时文件名被压得更短，且引入一个与 `max-width:45%` 并存的新宽度来源，两套机制易冲突 |
| **提高最小拖动宽度**（用户选择题第 3 项） | 用户选项 | 用户未选；改变 `PANE_LIMITS['columns:changes'].min`，违背「拖动效果与默认宽度保持一致」 |
| **文件名 `flex-shrink:0` 保证文件名不压** | 「文件名保持不压缩」的字面读法 | 会让文件名以内容宽度撑开并挤掉 `flex:none` 的统计，违背 req/2；采用解释见 D2 的收缩比例段落 |
| **新增 `showPath` 行 Config / 布局字段，把展示做成可配置** | 「原来有→不展示→现在展示」的来回 | 用户本次明确要求展示，且对齐结论要求 `hideDir` 清零；新增字段会动 `LAYOUT_KEY` schema 与 21 门词典，属擅自扩张（§6.2） |
| **只给「变更」区改，待提交区另写一段路径 JSX** | req/3 的字面读法 | 两区已共用 `ChangeRow`，另写会制造两套机制与不一致风险；v0.38.1 刚统一过（§0.2） |
| **把 `renderToStaticMarkup` 直驱 `ChangeRow` 塞进 `tests/smoke.mjs`** | 上一层 D4 | `tests/smoke.mjs` 无 react、`ChangeRow` 在工厂闭包内无法在该测试里切片直驱；`ssr-check` 只渲染空态（§1.3、D4）。注意：验收组用 `/tmp` 脚本 + 依赖注入**已真实执行**组件级渲染并拿到两区 HTML，这与「塞进 smoke」是两件事，本设计只否决后者 |
| **本轮起隔离实例跑 `layout-probe`** | AGENTS.md「改到有数据才出现的代码必须跑」 | 环境不具备干净实例；AGENTS.md 同时要求不替用户重启、收尾不留孤儿进程。如实标注为遗留风险（§6.5），不安排后续阶段 |

### D7 — 影响面汇总与决策间一致性（核对项 8/9/10/11 的收口）

- **实现细节 vs 设计决策**：D1（恢复哪一段、两区同源）、D2（弹性与色阶的取舍、收缩比例）、D3（清零旧机制与显式不动清单）、D4（验证手段的取舍）、D5（边界/风险/回退）、D6（备选取舍）、D7（一致性收口）都是有取舍、有代价、可独立判断的**决策**；「把 `14994` 的条件改成 `depth >= 0`」「删改前 `20321` 那行 CSS」这类是决策下的**实现细节**，写在各决策的「具体落点」里，不单独升格为决策。
- **落点齐备**：包 = `dsh-ide-git`；文件 = `src/client.js`（`ChangeRow` / `entryRow` / 待提交 `E(ChangeRow,…)` / `CSS` 数组三条）、`tests/smoke.mjs`（一个测试）、`CHANGELOG.md`（一条）；符号与行为变化见 §1.1 与 D1–D3 的「具体落点与行为变化」。
- **决策间无冲突**：D1 与 D2 作用于同一个类名且方向一致（恢复 + 可收缩 + tertiary 色）；D2 与 D3 共同保证尺寸体系不变；D3 的「删 `hideDir`」不影响 `ugitFlat` 的其它用途；D4 的验证手段与 D5 的「不跑真机探针」边界互相说明而非矛盾（D4 说「应跑但环境不具备」，D5 把它列为遗留风险并给具体命令）；§0.3 每个决策都有来源，无孤儿决策。
- **该做而未表态的逐条表态**：①「是否改默认宽度」→ 不改（D3）；②「是否改拖动范围」→ 不改（D3 / D6）；③「是否改目录分组模式」→ 不改（D1 影响面、§1.3）；④「是否改提交详情文件行 JSX」→ 不改，只连带吃 CSS（D2 影响面B）；⑤「是否新增文案/配置/宿主方法/事件」→ 不新增（§6.1）；⑥「是否发版/改版本/动 README/徽章」→ 不发不改（§6.1）；⑦「是否动用户实例/重启宿主/起隔离进程」→ 不动、只给步骤（§6.1 / §6.5）；⑧「是否写 OpenSpec/改 AGENTS.md」→ 不写不改（文首 + §6.1）；⑨「是否修既有基线失败」→ 不修、如实标注（D4 / §6.5）；⑩「是否给路径定宽或提高最小宽度」→ 都不（D6）。
- **实现者据此可独立判断的程度**：读 §0.2 知道每个歧义采用哪种解释，读 §1 知道每个符号的真实位置与能力缺口，读 D1–D3 知道改哪几行、为什么、影响谁，读 D4 知道跑什么、什么不该假装通过，读 D5–D7 知道边界、回退与备选。

## 双向追溯总表（改写后通读确认）

| 需求 / 约束 → 决策 | 决策 → 需求 / 约束 |
| --- | --- |
| req/1 → D1、D2 | D1 → req/1、req/3、`519ca1e`、不变量 7/12 |
| req/2 → D2、D3 | D2 → req/1、req/2、用户选择题、既有 CSS |
| req/3 → D1、D3 | D3 → 完成判据④、`519ca1e` 的死参数 |
| 用户选择题「压缩路径、行数恒显」→ D2、D6 | D4 → 完成判据⑤⑥、两道自检纪律、变更记录纪律 |
| 完成判据①–③ → D1、D2、D3 | D5 → 对齐结论「明确不做」、核对项 16–21、AGENTS.md 多项不变量 |
| 完成判据④ → D3 | D6 → 核对项 7、用户选择题三个选项 |
| 完成判据⑤ → D4 | D7 → 核对项 8/9/10/11 |
| 完成判据⑥（兼容类名）→ D3 的显式不动清单 | §0.3 表为反向追溯的权威版，本表为通读复核 |

**仍无法确定的一项（不含糊带过）**：`.dig-row-sub` 在 200px 极限列宽下与 `.dig-row-label` 的实际收缩比例，需要在干净隔离实例上用 `scripts/layout-probe.mjs` 或浏览器 DevTools 读取 `.dig-row-label` / `.dig-row-dir` / `.dig-stat-add` 三者的 `getBoundingClientRect()` 才能给出实测值；本轮用 CSS 规范推理 + 源码断言，并在 §6.5 写明确切命令与观察点。除此之外，设计里提到的符号、路径、CSS 规则、测试文件与失败用例行号均已用 `grep -n` / `sed -n` 在仓库中确证。
