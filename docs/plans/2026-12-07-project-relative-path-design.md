# 变更/待提交行路径改为相对当前工程（2026-12-07）

> 本文件是本轮需求的完整方案草稿；`.dsh/design/<task-id>.md` 是指向它的摘要。任务级别 l1，设计先于代码。

## 0. 需求编号、对齐结论与歧义

| 编号 | 原始诉求 | 对齐结论 | 落实决策 |
| --- | --- | --- | --- |
| req/1 | 展示的路径从当前工程的路径开始计算，不以 git 中该文件的路径计算；一个 git 下多个项目在不同子目录，git 路径会非常长 | 会话 cwd 相对仓库顶层 `repoRoot` 的前缀就是「当前工程」，裁掉 `item.path` 的该前缀后再取目录段 | D1、D2 |
| req/2 | 示例：`a/b/test_project1/folder1/a.txt` 只显示 `folder1`；工程根文件 `a/b/test_project1/b.txt` 显示 `/` 或空 | 采用**空串**（工程根文件目录段为空）；`/` 也允许但不采用，理由见 §0.1 | D2 |
| req/3 | 两区效果一致，拖动时行数恒显、默认宽度不变（上一轮既有的约束延续） | 两区已共用同一个 `ChangeRow`，把裁剪后的目录段作为 prop 传给该组件，一次落地两区生效；CSS/尺寸体系零改动 | D2、D3 |
| 澄清点 | 「当前工程的路径」由哪个已有数据确定 | 用户选择题答「**用会话 cwd 与 repoRoot 的差值（推荐）**」：工程根 = `props.cwd` 相对 `props.base.repoRoot` 的前缀；cwd 即仓库顶层时前缀为空，路径退回与现在相同 | D1、D4 |
| req/4（实现阶段追加） | 不展示非当前「工作区」所在目录中文件的变更，避免同一个 git 下不同工程的变更一起显示 | 用户选择题答「**只过滤变更列表 + 同步头部计数（推荐）**」：列表/计数/空态/多选/Ctrl+A/选中清理都用同一过滤集合，待提交区与 pathspec commit 语义不动 | **D5** |

### 0.1 采用的解释、被排除的解释与理由

- **「当前工程」的口径**：采用 `cwd - repoRoot` 的差值。仓库里已有**完全同源**的既有逻辑：`ChangesPanel.changeItems` 的 `props.ugitFlat === true` 分支（`src/client.js:15427-15437`）已经算出 `root`/`cwd`/`prefix` 并用 `outside(path)` 把「cwd 之外的文件沉到列表最下面」。本轮把这段抽成模块级纯函数复用，不引入第二套口径。被排除：①按变更文件自动推最长公共前缀（工程只有一个文件变更、或变更横跨多个工程时结果不稳定，且与既有沉底规则不一致）；②新增可配置的项目根字段（动配置 schema、21 门词典与设置 UI，超出「稍处理一下」范围；用户选择题未选）。
- **工程根文件显示什么**：采用**空串**（与 `dirName('a.txt') === ''` 的既有语义一致，渲染 0 宽 span、无可见噪声）。被排除 `/`：会在宽列里给一个无信息的斜杠，且与「目录段为空」的既有边界语义不一致；用户明确说「`/` 或者为空 `""` 应该都可以」。
- **只改展示，不改数据**：`item.path` 仍是 git 相对路径，供 `onStage`/`onUnstage`/`onDiscard`/`onDiff`/pathspec/右键/选中/双击/撤回使用；本轮只改目录段的**展示文本**，绝不改这些消费者。用户说「路径展示」，不是改路径数据。
- **`title` 悬停全路径**：保持 `item.path`（git 相对路径）不变——它与 diff/复制路径/右键动作的口径一致，且用户没要求改悬停；目录段只是行内相对工程的短提示。

### 0.2 反向追溯

| 决策 | 来源 |
| --- | --- |
| D1 抽 `projectPrefixOf` 并复用既有沉底口径 | req/1；用户选择题；`src/client.js:15427-15437` 既有逻辑；AGENTS.md 不变量 7/12 |
| D2 `projectDirOf` 裁剪 + 两区同源传入 | req/1、req/2、req/3；上一轮「两区共用 `ChangeRow`」的实现；不变量 4/12 |
| D3 验证与防回归 | 对齐结论完成判据④；`tests/smoke.mjs` 既有断言/切片惯例；`scripts/ssr-check.mjs` 四 needle；变更记录纪律 |
| D4 边界、不做、风险与回退 | 对齐结论「明确不做」；AGENTS.md 不变量 1/4/7/9/10/11/13 |
| D5 只过滤变更列表并同步计数 | req/4；用户选择题；`visibleFlatRowsOf` / `visibleChangeCountOf` / `changeItems` / `onChangesKeyDown` 既有调用链；不变量 4、12 |

## 1. 现状核对（逐个确证）

- `dirName(filePath)`：`src/client.js:11406-11410`，`lastIndexOf('/')` 取目录段；`baseName` 在 `:11400`。
- `ChangeRow`：`src/client.js:15090` 起，`memo` + 手写比较器（`:15159`）。目录段渲染在 `:15134`：`depth >= 0 ? null : E('span', { className: 'dig-row-sub dig-row-dir' }, projectDirOf(item.path, props.projectPrefix))`（改前是 `dirName(item.path)`）。
- `ChangesPanel`：`src/client.js:15161` 起；`entryRow`（`:15368`）与待提交循环（`:15519` 起）都构造 `E(ChangeRow, …)`；`changeItems` 的 `useMemo` 依赖数组（`:15542`）已含 `props.cwd`、`props.base`。
- 既有 prefix 逻辑（实现后被 D1/D5 抽成纯函数复用；改前源码的 `:15427-15437`，现为 `:15482` 的 `const prefix = projectPrefix`）（`root` 取 `props.base.repoRoot`，`cwd` 取 `props.cwd`，`prefix` 为 `a/b/test_project1/` 形态，`outside(path)` 用于沉底排序）。
- `Panel` 把 `cwd`/`base`/`pendingPaths` 等传给 `ChangesPanel`（`:19409` 起）；`base = useMemo(() => ({ cwd, repoRoot }), [cwd, repoRoot])`（`:16819`）。
- 提交详情文件行（`:16452`）也用 `dirName(file.path)`，但它是**提交详情区**而非「变更」/「待提交」列表，用户未要求改，本轮不动（D4 显式排除）。
- `tests/smoke.mjs` 用 `new Function(core + 'return …')` 直驱模块级纯函数（如 `pending dedup core`），本轮沿用该惯例。
- `pending dedup core` 的真实切片标记在 `:11507` / `:11655`（`/* ---- pending dedup core … ---- */` 与 `/* ---- end pending dedup core ---- */`），本轮新增的 两者都必须使用同款成对标记，才能被 `tests/smoke.mjs` 一致地切片。
- 既有基线失败用例的真实起始行是 `tests/api.test.mjs:643 pull defaults to merge …`（断言落在 705 行附近），设计里若引用行号以该行为准；前几轮 CHANGELOG 里的 `:585` / `:647` 是旧行号。

### D1 抽 `projectPrefixOf(cwd, repoRoot)` 复用既有沉底口径

**选了什么**：在 `src/client.js` 的模块级纯函数区（`dirName` 附近，`:11406`，且位于**带 `/* ---- project path core ---- */` / `/* ---- end project path core ---- */` 标记**的 core 块内，供 `tests/smoke.mjs` 用既有 `new Function(core + 'return …')` 惯例直驱）新增两个**自足**的纯函数：

```js
/* ---- project path core ---- */
function projectPrefixOf(cwd, repoRoot) { … }   // 返回 '' 或 'a/b/test_project1/'
function projectDirOf(path, prefix) { … }       // 返回裁剪后的目录段
/* ---- end project path core ---- */
```

`projectPrefixOf` 逐字复用 `:15427-15437` 的规则：`root` 非字符串或空 → `''`；`cwd` 非字符串 → `''`；`cwd.startsWith(root)` 才取 `cwd.slice(root.length).replace(/^\//,'')`，去掉尾部 `/`，非空则补一个 `/`。额外收紧一处边界：要求 `cwd === root` 或 `cwd.slice(root.length).startsWith('/')`，避免 `repoRoot='/x/a'`、`cwd='/x/ab'` 被误判成子目录（旧沉底逻辑没有这个守卫，本轮抽函数后两处一起受益）。

**两个函数必须自足**：`projectDirOf` 不调用模块级的 `dirName`（它在 core 块外，切片直驱会 `ReferenceError`），而是自带同一口径的 `lastIndexOf('/')` 逻辑；这样 `tests/smoke.mjs` 只切 `project path core` 一段就能拿到真实返回值，符合本仓 `pending dedup core` / `pane sizing core` 的既有惯例（核对项 14）。

**为什么**：用户选择题选的就是 cwd 与 repoRoot 的差值，而仓库里已有的沉底逻辑算的是同一个值；抽成纯函数既避免两套口径漂移，又能被 smoke 直驱验证。被否决：①在 `ChangesPanel` 里内联再算一遍（不可直驱、与沉底逻辑重复）；②改宿主 `summary` 返回工程相对路径（污染只读接口、会破坏 pathspec/diff/右键，且 AGENTS.md 不变量 19 明确仓库绑定根是仓库顶层）。

**影响面**：`src/client.js` 新增两个纯函数与一个带标记的 core 块；`changeItems` 的既有 prefix 段（`:15427-15437`）改为调用 `projectPrefixOf(…)`（见 D2 的作用域说明），`outside` 语义不变（只是多了分隔符边界守卫）。`sortKey`/窗口化/沉底排序/选中键都不动。

### D2 `projectDirOf` 裁剪目录段，两区同源传入 `ChangeRow`

**选了什么**：`projectDirOf(path, prefix)` 返回**展示用目录段**，规则按以下**唯一顺序**执行（消除描述与伪代码可能的歧义）：

1. `path` 非字符串 → `''`；`prefix` 非字符串 → 当作 `''`。
2. 以 `/` 结尾（忽略目录 `dist/`）→ `''`（沿用既有语义）。
3. `dir = path.lastIndexOf('/') < 0 ? '' : path.slice(0, path.lastIndexOf('/'))`（与 `dirName` 同口径的自足实现）。
4. 若 `prefix === ''` → 直接返回 `dir`（cwd 即仓库根时退回与现在相同）。
5. 令 `head = prefix.slice(0, -1)`（去掉末尾 `/`）。若 `dir === head` → 返回 `''`（工程根文件）；若 `dir.startsWith(prefix)` → 返回 `dir.slice(prefix.length)`（工程内子目录）。
6. 其余（工程外路径）→ 返回 `dir` 原样，不误裁、不伪装成工程内；这与既有「cwd 之外的文件沉底」的语义一致——它们仍是同一个 git 仓库的变更，只是不属于当前工程。

第 5 步的顺序保证工程根文件（`dir = 'a/b/test_project1'`）不会被 `startsWith('a/b/test_project1/')` 漏判后再走到第 6 步；`outside` 的判定仍用 `path.startsWith(prefix)`（既有 `outside`，`:15437`），与展示裁剪是两件事、互不冲突。

**作用域落点（必须写清，否则实现会拿不到值）**：`entryRow`（`:15368`）定义在 `changeItems` 的 `useMemo`（`:15409`）**之外**，且被 `emitGroup` 的分组视图复用；待提交循环（`:15519`）在 `useMemo` 内。因此 `projectPrefix` 不能只从 `useMemo` 内部取，而要在 `ChangesPanel` 顶层、`entryRow` 之前用 `useMemo` 算一次：

```js
const projectPrefix = useMemo(() => projectPrefixOf(props.cwd,
  props.base !== undefined && props.base !== null && typeof props.base.repoRoot === 'string' ? props.base.repoRoot : ''),
  [props.cwd, props.base])
```

`entryRow`（`:15368`）与待提交循环（`:15519`）都把 `projectPrefix: projectPrefix` 传给 `ChangeRow`；`changeItems` 的既有 prefix 段改为 `const prefix = projectPrefix`，`outside` 闭包继续用同一个值；`useMemo` 依赖数组（`:15542`，已含 `props.cwd`/`props.base`）**补 `projectPrefix` 一项**，保证切换会话/仓库时列表重算（不变量 12：hooks 依赖数组渲染期求值，`projectPrefix` 必须先声明）。`useMemo` 与 `entryRow` 都在 `ChangesPanel` 函数体内、无 TDZ 问题。

`ChangeRow` 增加一个**可选** prop `projectPrefix`（默认 `''`），目录段改为 `projectDirOf(item.path, props.projectPrefix === undefined ? '' : props.projectPrefix)`；memo 比较器（`:15159`）补 `prev.projectPrefix === next.projectPrefix`，否则公共 `memo` 组件切换工程后不刷新目录段（本轮最坏后果之一）。

**为什么**：两区已共用 `ChangeRow`，一个可选 prop 让默认行为零变化、两区天然一致（req/3）；裁剪只影响展示文本，符合 §0.1「只改展示不改数据」。被否决：①在 `entryRow`/待提交循环各写一遍裁剪（两套机制）；②把裁剪后的路径写进 `item.path`（会破坏所有消费者，见 §0.1）；③新增 `showPath`/工程根配置字段（用户选择题排除，且动 schema/词典）。

**示例验证（纯函数直驱）**：`projectPrefixOf('/repo/a/b/test_project1','/repo') = 'a/b/test_project1/'`；`projectDirOf('a/b/test_project1/folder1/a.txt','a/b/test_project1/') = 'folder1'`；`projectDirOf('a/b/test_project1/b.txt','a/b/test_project1/') = ''`；`projectDirOf('a/b/test_project1/folder1/sub/c.txt', …) = 'folder1/sub'`；`projectDirOf('other/z.txt', …) = 'other'`（不在工程内保持原样）；`projectPrefixOf('/x/ab','/x/a') = ''`（分隔符边界守卫）；`projectPrefixOf('/repo','/repo') = ''`（cwd 即仓库根）。

**影响面**：仅 `ChangeRow` 的目录段文本与 memo 比较器、`entryRow`/待提交循环各一行传参、`changeItems` 的 prefix 来源；`title`、状态字母、±统计、权限徽标、文件类型图标、行尾动作、行高、CSS 弹性、色阶、默认宽度 290px 与 200–640 拖动范围全部不变（req/3 + 上一轮约束）。

### D3 验证与防回归

**选了什么**：`tests/smoke.mjs` 新增一组测试直驱 `project path core` 切片（`new Function(core + 'return { projectPrefixOf, projectDirOf }')`，core 自足、不依赖 `dirName`），覆盖：正常多项目前缀、工程根文件空串、嵌套目录、cwd 即仓库根（前缀空、退回原目录段）、cwd 不是 repoRoot 子目录、分隔符边界 `/x/ab`、非字符串/空值、忽略目录 `dist/`、不在工程内保持原样、深层前缀、用户原例 `a/b/test_project1` 逐字复现。并补接线断言：`ChangeRow` 目录段调用 `projectDirOf`、memo 比较器（`:15159`）含 `projectPrefix`、顶层 `useMemo` 计算 `projectPrefix`、`changeItems` 依赖数组（`:15542`）含它、`entryRow`（`:15368`）与待提交行（`:15519`）都传该 prop、两区仍复用同一个 `ChangeRow`、`dig-stat-*`/`.dig-mini` 仍 `flex:none`、`PANE_DEFAULTS['columns:changes']={px:290}` 与 `PANE_LIMITS` 200–640 不变。

**为什么 / 被否决**：`tests/smoke.mjs` 是纯文件级测试，纯函数直驱是本仓既有惯例；`scripts/ssr-check.mjs` 只渲染初始空态、显式不覆盖有数据的 chrome，仍按四 needle（`scripts/ssr-check.mjs:86`）/四座位跑以抓 TDZ/词典/`t` 崩；`scripts/layout-probe.mjs` 需干净隔离实例（独立 `DSH_HOME` + 3099 + 发布版 CLI），本轮环境不具备则如实标注未跑、不安排后续阶段。既有基线失败 `tests/api.test.mjs:643 pull defaults to merge` 经 `git archive HEAD` 复跑同样失败，不改、不假装通过。被否决的验证手段：把 `renderToStaticMarkup` 塞进 `tests/smoke.mjs`（该测试无 react、`ChangeRow` 在工厂闭包内无法切片直驱，上一轮已否决；可用 `/tmp` 脚本 + 依赖注入另做组件级渲染，但不作为 smoke 的一部分）。

**执行清单**：`node --check src/client.js`、`node --test tests/smoke.mjs`、`node scripts/ssr-check.mjs`（临时 `DSH_HOME` 软链 `react@18.3.1` 与 `react-dom@18.3.1_react@18.3.1`）、`npm test`、`git diff --check`；`CHANGELOG.md` 的 `## Unreleased` 追加一条。

**验收组发现的文档契约缺口（已修复，不安排后续阶段）**：`README.md:29` 与 `README_EN.md:18` 原写「扁平全路径 / flat full-path rows」，与实现（相对当前工程的短路径 + 只展示当前工程目录内的变更）不一致；按「以实现为准修正文档」改了两份 README，并在 v0.38.5 smoke 测试补 4 条防漂移断言，CHANGELOG 补「文档同步」说明。**l2 债务**：本任务被门禁抬到 l2 后已写 `openspec/changes/update-project-relative-path/` 四件套，`openspec validate update-project-relative-path --strict --json` 输出 `passed 1 / failed 0`、全 changes `7 passed / 0 failed`。

### D4 边界、不做、风险、回退与安全

### D5 只过滤变更列表并同步头部计数（req/4，实现阶段追加）

**选了什么**：在 `project path core` 内新增第三个自足纯函数 `projectVisibleOf(path, prefix)`：`prefix === ''` 恒为 `true`（cwd 即仓库根时行为完全退回现状、不过滤任何文件），否则返回 `typeof path === 'string' && path.startsWith(prefix)`。把这个判定作为**唯一过滤口径**接到六处：

1. `visibleFlatRowsOf(groups, pendingPaths, prefix)` 与 `visibleChangeCountOf(groups, pendingPaths, prefix)`（`pending dedup core`，`:11516` / `:11530`）：在既有 `pendingIsMarked` 之后追加 `projectVisibleOf(item.path, prefix)` 判定，两个函数同一个参数、同一条规则，天然保证列表与计数一致；`prefix` 缺省（`undefined`）时不过滤，既有 smoke 直驱调用零变化。
2. `ChangesPanel` 顶层 `projectPrefix`（D2）作为 `visibleChangeCount`（`:15292`）与 `changeItems` 扁平列表（`:15484`）的第三个实参；`changeItems` 的 `useMemo` 依赖数组补 `projectPrefix`。
3. 空态（`:15700`）沿用 `visibleChangeCount`，无需单独改表达式。
4. `Panel` 的选中键清理 `useEffect`（`:18284-18296`）与 `onChangesKeyDown` 的 Ctrl+A（`:18303` 起，Ctrl+A 在 `:18336-18342`）：在 `pendingPaths.has(...) !== true` 之外再要求 `projectVisibleOf(entry.path, projectPrefix)`，避免选中不可见的工程外行。

**为什么**：用户追加需求是「不展示非当前工作区所在目录中文件的变更」，动机是同一个 git 下不同工程的变更不该混在一起；用户选择题明确「只过滤变更列表 + 同步头部计数」。待提交区是用户右键主动标记的 `PENDING_KEY` 路径集合、提交时按这些路径做 pathspec commit，若在两区都过滤会出现「看不见但仍会被提交」的危险，故**待提交区行数/路径集合与过滤前一致**，`projectDirOf` 的「工程外路径保持原样」分支仍为它保留（此时 prefix 不裁是合理的）。被否决：①两区都过滤（隐藏但照旧提交）；②只过滤展示、计数不动（计数与列表不一致）；③改宿主 `summary` 只返回工程内条目（污染只读接口、破坏 pathspec/diff/右键，违背不变量 19）。

**影响面**：仅客户端半 `src/client.js` 的两个既有纯函数签名（可选第三参）+ 六处接线；`item.path` 数据、宿主半、21 门词典、`PENDING_KEY`/`LAYOUT_KEY`/`PANES_KEY` schema、分区模型、三个 chrome、CSS 弹性/色阶、默认 290px 与 200–640 拖动范围、右键/双击/撤回/`confirm:true` 链路全部不变。前缀为空时逐字退回现状（这一点由纯函数断言守住）。

**完成判据（追加）**：`projectVisibleOf('a/b/test_project1/folder1/a.txt','a/b/test_project1/') === true`、`projectVisibleOf('other/z.txt','a/b/test_project1/') === false`、`projectVisibleOf('other/z.txt','') === true`；同一份五组数据在 `visibleFlatRowsOf` 与 `visibleChangeCountOf` 下过滤结果一致；待提交区行数与 `pendingRowsOf` 输出不受 prefix 影响。

**明确不做（逐条理由）**：①宿主半/`summary`/任何 HTTP 路由（只改展示文本与展示集合）；②`item.path` 语义与所有消费者（§0.1）；③提交详情文件行的 `dirName(file.path)`（不在用户点名的两区）；④`title` 悬停全路径（与 diff/复制路径口径一致）；⑤新增文案键/21 门词典/配置字段（用户选择题排除）；⑥`PANE_*`/`PANES_KEY`/`paneGeometry`/CSS 弹性与色阶（req/3 要求不变）；⑦`UGIT_TABS`/`LAYOUT_KEY`/`PENDING_KEY` schema 与读写（D5 不动待提交区）；⑧分区模型与三个 chrome；⑨右键/双击/撤回/提交/`confirm:true` 链路（不变量 4；D5 只调整**选中键集合**与 Ctrl+A 的可选范围，不改动作本身）；⑩发版/版本字段/徽章（README 两份已按实现修正路径契约，见下）；⑪替用户重启 `dsh web`、起隔离实例、动 `node_modules`/tarball；⑫修既有基线失败；⑬写 `AGENTS.md`。

**易误认但排除**：给工程根文件显示 `/`（采用空串，§0.1）；把裁剪做成设置项；统一提交详情文件行；顺手改沉底排序口径（只加分隔符边界守卫，语义不变）；本轮起隔离实例跑 `layout-probe`。

**最坏后果与影响面**：纯函数算错前缀会让目录段误裁或显示过长 git 路径，最坏只是行内文本不对；`ChangeRow` 是 `memo` 公共组件，若比较器漏了 `projectPrefix`，切换会话/仓库后目录段不刷新。影响仅客户端半面板内两区文件行，不影响仓库数据、宿主服务、其它 Tab。

**回退路径**：改动集中在 `src/client.js` 的两个纯函数 + `ChangeRow` 一行条件/比较器 + 三处传参、`tests/smoke.mjs` 一组测试、`CHANGELOG.md` 一条；无数据格式迁移、无已发布接口语义变更、无持久化写入，反向 patch 即可完全回退，客户端半硬刷新生效，无需重启宿主。

**安全与权限边界**：不触及认证/授权/沙箱/凭据；不新增路由、不读 `ctx` 服务、不加 git 调用、不碰 `isTrusted(req)`（不变量 5）、`confirm:true`（不变量 4）、argv 校验（不变量 3）。目录段仍是 React 文本子节点（`dangerouslySetInnerHTML` 出现 0 次），不扩大文件访问、不引入 XSS。

**已知遗留风险**：①`scripts/layout-probe.mjs` 未跑（需干净隔离实例），但本轮不改 CSS 与尺寸体系，行数恒显/默认宽度由上一轮 Chrome 三档 `getBoundingClientRect()` 实测与 smoke 断言守住；建议自备干净实例时跑确切命令并看 `.dig-stat-add` 是否仍在 `.dig-row` 内。②**用户实例已在上一次请求中重打 tarball 并重装**（`node_modules/dsh-ide-git/src/client.js` 当时与仓库 sha256 一致），但**本轮**改动尚未打包进实例，页面仍看不到新行为；需再次重打 tarball → 重装 bundle → 由用户自己硬刷新（客户端半改动无需重启宿主），不代劳重启。③`npm test` 的既有基线失败不修、如实标注。

**双向追溯与独立可判断性**：req/1 → D1（`projectPrefixOf`）、D2（`projectDirOf` 与 `ChangeRow` 接线）；req/2 → D2 第 5 步与示例验证；req/3 → D2（两区同源 + 影响面里 CSS/尺寸不变）、D3（断言守住）、D4（不做清单）；req/4 → D5；用户选择题 → D1 的取法与 D5 的过滤范围；完成判据①–⑤ → D1/D2/D3/D4，⑥–⑧ → D5；文档契约一致（l2 新增 Scenario）→ D3/D4 的 README 修正与防漂移断言。反向：D1 → req/1、用户选择题、既有沉底逻辑；D2 → req/1/2/3、上一轮两区同源实现；D3 → 完成判据④⑤、两道自检纪律；D4 → 对齐结论「明确不做」、AGENTS.md 不变量 1/3/4/5/7/9/10/11/12/13/19；D5 → req/4、用户选择题、既有调用链与不变量 4/12。无孤儿决策，五节决策均为有取舍、有代价、可独立判断的选择；实现细节（哪一行 CSS、删哪个 prop）都留在各决策的落点里，不升格为决策。

**该做未表态逐条表态**：①改 `item.path` 数据 → 不改（§0.1、D4）；②改 `title` 悬停 → 不改（§0.1、D4）；③改提交详情文件行 → 不改（§1、D4）；④改工程外路径展示 → 保持原样（D2 第 6 步）；⑤工程根文件显示 `/` → 不采用、用空串（§0.1）；⑥改沉底排序口径 → 只加分隔符守卫、语义不变（D1）；⑦新增配置/文案键 → 不新增（D4）；⑧发版/版本/徽章 → 不动；README 两份按实现修正路径契约（文档同步，见下）（D4）；⑨替用户重启/起隔离实例 → 不动（D4）；⑩修既有基线失败 → 不修、如实标注（D3）；⑪写 OpenSpec 产物 → 本任务被门禁抬到 l2 后已补 `update-project-relative-path` 四件套并 `openspec validate --strict --json` 通过（D3 收口）；这不是需求扩张而是交付纪律要求。
