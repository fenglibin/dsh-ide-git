# 技术决策

> 本文件是 l2 的 `record_spec(kind: 'design')` 产物，须自足可判断；完整方案草稿与 21 项核对记录在 `docs/plans/2026-12-07-pending-row-parity-design.md`，`.dsh/design/<task-id>.md` 是指向它的摘要。三处冲突时以本文的**决策编号**与草稿的**完整论证**为准，行号仅作定位提示（实现后已整体偏移，见 §4）。

需求编号：req/1「加入待提交后不消失、是否升级回滚，仔细检查一下原因」、req/2「待提交区文件列表效果与变更完全一样，只是移了一个区域」、req/3「『全部移出待提交区』看不到了，检查是否存在还是升级导致不展示」。对齐结论：req/1 与 req/3 的交付物是**根因证据链与生效步骤**（不是新增去重代码或改用户实例）；req/2 的「完全一样」解释为行内视觉与信息一致、唯一允许的差异是行尾动作与分区归属；不新增文案键、不改宿主半与 `PENDING_KEY` schema。

### D1 待提交区复用 `ChangeRow` 的真实变更条目

**选了什么**：`src/client.js` 的 `pending dedup core` 块（`11483-11536`，实现后）新增模块级纯函数 `pendingRowsOf(groups, pendingPaths)`（`:11521`），从五组真实 `summary.changes` 条目（conflicted/staged/unstaged/untracked/ignored）按 `pendingPaths`（`Set<string>`）迭代顺序输出 `{ key:'pending', item }`；同路径多组取第一组；summary 里找不到的路径（被忽略、提交后状态已变、历史手填）用最小 `{ path }` 兜底，不丢标记、不改集合内容；`null`/`undefined` 返回空数组。`ChangesPanel.changeItems` 的 `props.ugitFlat === true` 分支把待提交循环（实现后 `:15395-15411`）由手写 JSX 换成 `E(ChangeRow, …)`，参数与 `entryRow`（`:15240`）同构：`item` / `group:'pending'` / `t` / `depth:-1` / `hideDir: props.ugitFlat === true` / `statsDeferred` / `selected: selection.has('pending:'+path)` / `onRowClick: handleRowClick` / `onDblClick: props.onDiff` / `onMenu: props.onChangeMenu`；`key` 仍 `'pending:'+path`，行高 `ITEM_HEIGHTS.row`（`:15633`，值 24）不变。

**为什么**：用户明确列举「文件的图标、修改还是新增的图标、增加或减少的行数等等」，唯一权威来源是真实 `summary.changes` 条目（`index`/`worktree`/`additions`/`deletions`/`binary`/`origPath`），`ChangeRow`（`:14971`）是唯一已实现这些渲染的组件（`FileTypeGlyph` `:12671`、`dig-file-status-*`、`dig-stat-add/del`、`dig-stat-mode`）；复用而非复制 JSX 能保证「只是移了一个区域」，且不会随平台 seed 演进而分叉。`pendingRowsOf` 与 `visibleFlatRowsOf`（`:11491`）对同一份五组数据互补划分，req/1 已有的去重语义不动。放进 `pending dedup core` 切片块可被 `tests/smoke.mjs` 用 `new Function(core + 'return …')` 直驱（v0.38.0 先例）。

**被否决的备选**：①手写第二套 `FileTypeGlyph`+状态字母+±统计 JSX（重复 mode-only/statsDeferred 逻辑、会漂移）；②从 `pendingPaths` 伪造 `{path,index:'',worktree:'',additions:0,deletions:0}`（状态退化成 `M`、统计全空，正是用户抱怨的现象，且会让 mode-only 徽标误报）；③改宿主 `summary` 为每个 pending 路径补条目（污染只读接口，`docs/plans/2026-12-01-pending-dedup-design.md` §D1 已否决「宿主 summary/classify 过滤」）；④放进 `ChangesPanel` 内部 `useMemo`（无法被 smoke 切片直驱，且不变量 12 的 TDZ 风险更大）；⑤按 git 状态重排 pending 集合（会改 `PENDING_KEY` 写回顺序，动持久化语义）。

**影响面**：仅 `src/client.js`。`changeItems` 的 `useMemo` 依赖数组（实现后 `:15421`）已含 `conflicted/staged/unstaged/untracked/ignored`、`selection`、`handleRowClick`、`props.ugitFlat`、`props.pendingPaths`、`props.onPendingRemove`、`props.onPendingRemoveAll`、`props.onDiff`、`props.onChangeMenu`，无需新增；`pendingRowsOf` 是模块级纯函数不进依赖数组。窗口化 `changeOffsets` / `visibleItems`、`useRubberBand` 的 `rectsOf`、`orderedRowKeys`（`:15092`）基于 `changeItems` 条目的 `kind`/`key`/`h`，本次不改这三者。既有行为变化：待提交行从「inbox 图标 + basename + minus」变成与变更行同款（图标/状态/统计），行尾仍只有一个「移出」；`dig-row-pending` 类名保留；双击 diff、单击选中、右键 `group==='pending'` 分支、Delete 纯待提交选中移出、分组头「全部移出」全部保持。

### D2 `ChangeRow` 加两个可选 prop 承载分区标记与行尾动作

**选了什么**：`rowClass`（根 className 拼接，待提交传 `'dig-row-pending'`；**仓库无 `.dig-row-pending` 专属 CSS 规则**，已用 `grep -n "\\.dig-row-pending" src/client.js` 确证只命中 className 拼接，高亮仍由 `dig-row-selected`（`:20329`）承载）与 `pendingActions` + `onPendingRemove`（为 true 时行尾只渲染一个 `dig-mini`「移出」按钮，`title: t('menu.pendRemove')` + `event.stopPropagation()`，不渲染 stage/unstage 与 discard）。`memo` 手写比较器（`:15034`）补 `prev.rowClass === next.rowClass && prev.pendingActions === next.pendingActions`；`onPendingRemove` 不进比较器（与既有 stage/discard 回调同一权衡：`togglePending` 是 `useCallback`，靠 `item` 引用变化重渲染）。

**为什么**：`ChangeRow` 是被 `entryRow` 等广泛引用的 `memo` 公共组件，硬编码 `group==='pending'` 分支会让所有调用方背上待提交语义，两个**可选** prop 让默认行为零变化。行尾必须保留「移出」否则用户无法退出待提交区，但 AGENTS.md 不变量 4（`confirm: true`）与 `changeMenu`（`:18396`）的 `group==='pending'` 分支明确不给 stage/discard，不能给破坏性动作开绕过确认链路的新入口。一个 `dig-mini` 而非两个，避免空按钮位并保持 `.dig-row:hover .dig-mini{opacity:1}`（`:20478`）显隐范式。

**被否决的备选**：①外层再包 div 叠样式（破坏 `.dig-row` flex 与 `ITEM_HEIGHTS.row` 固定行高、窗口化）；②新增 `PendingChangeRow` 组件（回到 D1 否决的①）；③`actions` 数组/渲染插槽（超出需求、给 memo 引入引用相等难题）；④`rowClass` 换成 `pending:true` 布尔（无法产出既有 `tests/smoke.mjs:3002` 与探针用的 `dig-row-pending` 类名）；⑤新增文案键（21 门词典须逐门同步，`grep -c "'menu.pendRemove':" src/client.js` = 21）。

**影响面**：仅 `ChangeRow` 定义与比较器（`:14971-15034`）；所有未传新 prop 的调用方行为不变。分组头 `dig-group-head dig-group-head-pending`（`:15383`）、`.dig-link`「全部移出」（`:15388`，自带 `margin-left:auto`）、`changeMenu`、Delete、pathspec 链路保持。CSS 段（`.dig-file-icon` `:20526`、`.dig-file-status-*` `:20467`、`.dig-mini` `:20477`、`.dig-stat-mode`）全部复用、不新增。

### D3 验证、回归边界与测试落点

**选了什么**：`tests/smoke.mjs` 新增 v0.38.1 测试（`:3119`）直驱 `pendingRowsOf` 的 `new Function(core + 'return …')`（顺序、真实条目引用与字段透传、与 `visibleFlatRowsOf` 互补划分、最小兜底、重复组取第一、`null`/`undefined`/空集合）+ 正则钉接线；`2993` 与 `2869` 两条因手写 JSX 消失而失效的既有断言改为**等价断言**（不静默回退覆盖，改写后 `:3002`/`:2871-2872`），v0.37.9 其余 8 条、v0.38.0 去重、21 门键集断言保持通过。执行 `node --check src/client.js`、`node --test tests/smoke.mjs`、`node scripts/ssr-check.mjs`（四 needle `:86`）、`npm test`（= `node --test` 五个测试文件）、`git diff --check`；`CHANGELOG.md` Unreleased 倒序加一条。

**为什么**：AGENTS.md 记载 `ssr-check` 只渲染初始态、**显式不覆盖**要有数据才出现的 chrome，`layout-probe` 才是带真数据的真机渲染且会捕获 pageerror；本轮改的正是待提交行，故须用直驱纯函数拿真实返回值 + 正则钉接线补覆盖面，真机探针如实标注未跑。

**被否决的备选**：①只加正则不直驱纯函数（v0.38.0 已把「实现与测试共用同一份规则」定为收口理由）；②为绿删掉 `2993`/`2869`（静默回退覆盖）；③本轮起隔离实例跑 `layout-probe`（需干净 `DSH_HOME` + 发布版 CLI + 独立端口，列为 §5.4 遗留风险）。

**影响面**：`tests/smoke.mjs`（新增 1 个 test + 2 条既有断言等价改写 + 若干正则断言）、`CHANGELOG.md`（1 条 Unreleased 条目）。宿主半 `src/host/*.js`、`tests/api.test.mjs` 等集成测试不改、不应受影响；`openspec/changes/update-pending-row-parity/tasks.md` 的 8 条清单与 `record_tasks` 报告一致。

### D4 根因证据链与「让实例生效」的交付

**选了什么**：把 `git reflog` / `stat` 链接数 / `shasum` / 特征符号计数 / `.install-backup-*` 内容等十条可复现命令的结论写进 CHANGELOG 与最终回复（草稿 §1.1 证据表）；给出「重打 tarball → 让 profile 的 `dsh.profile.bundles` 依赖指向新 tarball 并重装 → 由用户自己刷新页面 / 重启 `dsh web`」的步骤（草稿 §1.2），**不**改 `node_modules`/profile `package.json`/`.pack/*.tgz`、**不**代劳重启 `dsh web`。

**为什么**：req/1、req/3 问的是「是否因为 dsh 升级导致回滚 / 不展示」「仔细检查一下原因」，对齐结论把完成判据定为「可核验的根因证据链与让用户实例生效的明确步骤」；AGENTS.md 明确「绝不替用户重启他的实例」「重启会打断他正在进行的回合，而且『什么时候重启』必须由他掌握」。本轮代码改动只在仓库侧客户端半，宿主半未动，因此不要求重启宿主（客户端半改动硬刷新即可）。

**被否决的备选**：①直接 `cp src/client.js` 覆盖 `node_modules/dsh-ide-git/src/client.js`（越权修改用户实例，且 `package.json` 仍指向旧 tgz，下次 profile 重装会再回滚）；②重写 `.pack/dsh-ide-git-0.36.0-ugit.tgz` 或改 profile 依赖指向仓库目录（越权、改变用户已选的安装形态，AGENTS.md 记载副本与硬链接两种形态都出现过）；③起隔离实例真机验证 root cause（不需要，证据链是文件级事实：sha256 / 链接数 / 符号计数 / git reflog，不依赖运行时）。

**影响面**：无代码影响；`CHANGELOG.md` Unreleased 条目、`.dsh/changes` 记录与最终回复的结论文字。结论为「不是 dsh 升级回滚插件代码，而是本仓库 11-27→12-01 的提交没有同步进用户实例的副本（实例加载 11-26 的 `dsh-ide-git-0.36.0-ugit.tgz`，落后 5 个提交）」，req/1 的去重与 req/3 的 `menu.pendRemoveAll` 在仓库 HEAD 存在、实例旧包缺失。

### D5 明确不做、易误认范围与生效责任边界

**选了什么（逐条表态）**：宿主半/`WRITE_METHODS`/git 调用、`PENDING_KEY` schema、`togglePending`/`removePendingMany`/`removePendingAll`、pathspec、`visibleFlatRowsOf`/`visibleChangeCountOf`、21 门词典、分组头与右键分支、目录树/图谱/diff、`layout-probe` 真机探针、实例文件、版本号与发版均**不做**（理由见草稿 §5 表：req/2 是纯客户端渲染；req/1/req/3 的功能已在 HEAD；动它们会扩大风险面、需写迁移或改变用户已选安装形态）。易误认但显式排除：连 `inbox` 图标或 stage/discard 一起照搬、做成 git 原生暂存（`docs/plans/2026-12-01-pending-dedup-design.md` 记录用户已明确否决）、「全部移出」搬到顶栏（`docs/plans/2026-11-27-four-fixes-design.md` §0.3.4 已否决）、新增 CSS 或 alias token、给待提交区加排序/多选复选框、改 `ITEM_HEIGHTS` 或窗口化模型。

**为什么**：对齐结论「明确不做」六项 + AGENTS.md「绝不替用户重启他的实例」；边界不写清，实现阶段会被当作遗漏而擅自扩张。

**被否决的备选**：把「修好实例」当成 req/1/req/3 的实现内容（越权，且重启时机由用户掌握）；把「不做」写成一句笼统的「其它不改」（无法逐条判定，改为表格逐项表态）。

**影响面**：无代码影响；约束 D1–D4 的改动范围，供实现与验收阶段逐条核对。

## 需求歧义、反向追溯与冲突裁决

- **req/1 字面歧义**：「文件没有从待提交中消失」字面上像「从待提交区消失」，但上下文（「加到待提交后」「记得原来正常」）、`2223e2c` 提交标题与 `.dsh/analysis/task-d8908eaa…` 对齐记录一致指向「加入后应从**变更列表**消失，只留在待提交区」。采用后者；被排除的解释「加入后应从待提交区也消失」会让待提交区永远为空，与 pathspec 提交、req/2、req/3 全部矛盾。
- **req/2 的「完全一样」与「必须能移出」冲突**：完全复用 `ChangeRow` 会带出 stage/discard（改 git index、触发不变量 4 确认链路），而既有注释与 v0.37.9 设计已明确「这些动作对『待提交』标签没有意义」。采用「行内视觉与信息完全一样，行尾仅保留一个『移出』`dig-mini`」；被排除：①连 stage/discard 照搬；②连 `inbox` 图标保留在行首（与用户列举的图标不一致）；③改分组头标题或计数文案（用户未要求，且动 21 门词典）。
- **req/1/req/3 是否要求「修好实例」**：采用「只交付根因证据链 + 生效步骤」，被排除「直接覆盖 `node_modules` 副本或替换 tgz」（越权、破坏用户实例）。
- **反向追溯**：D1、D2 ← req/2 与对齐结论「信息来自真实 `summary.changes` 条目」+ 不变量 7/12；D3 ← 完成判据④ + AGENTS.md 两道自检覆盖面 + 变更记录纪律；D4 ← req/1、req/3 的「仔细检查原因/检查是否存在」+ 完成判据①③ + 安装形态纪律；D5 ← 对齐结论「明确不做」+ AGENTS.md 重启纪律。五组决策均有来源，无无来源决策；`pendingRowsOf` / `rowClass` / `pendingActions` 三个新结构均为实现 req/2 的最小结构，非需求外的额外功能。
- **决策间不矛盾**：D1 与 D2 是同一处改动的「调用方 / 被调方」，若冲突以 **D2 对 `ChangeRow` 的定义为准**；D3 只加测试与文档，D4/D5 是交付与边界。

## 与仓库现状自洽（逐个确证）

- **符号与模块**：`pendingRowsOf`(`11521`)、`visibleFlatRowsOf`(`11491`)、`visibleChangeCountOf`(`11504`)、`FileTypeGlyph`(`12671`)、`ChangeRow`(`14971-15034`)、`ChangesPanel`(`15036`)、`entryRow`(`15240`)、`ITEM_HEIGHTS`(`15633`)、`orderedRowKeys`(`15092`)、`handleRowClick`(`15104`)、`removePendingAll`(`17402`)、`changeSelectionGroups`(`17951`)、`onChangesKeyDown`(`18138`)、`changeMenu`(`18396`) 均在 `src/client.js`，无跨模块错配；`useRubberBand`/`changeOffsets`/`visibleItems`/`rectsOf`/`readOnly`/`statsDeferred`/`dig-stat-mode`/`dig-row-nested` 均实测存在（`grep -c` 分别 7/8/2/6/19/10/3/1）；21 门 `menu.pendRemove` 计数 = 21。
- **同名符号不冲突**：`rowClass` 在 `:12981` 是另一个组件内的局部函数（`const rowClass = (row) => 'dig-pick-row'`），与 `ChangeRow` 的 `props.rowClass` 作用域不同；`onPendingRemove` 原已是 `ChangesPanel` 的 prop，D2 只是透传，不新增 Panel prop 名。无新 localStorage 键、`ctx.locale` 命名空间、宿主方法、事件类型或 `cordis.patch.yml` insert 行（不变量 11）。
- **仓库约定**：不变量 1（client 只 require 基线模块、`__ModuleLoader__.load` 包装）、2（宿主半不动）、3/4/5（argv、`confirm:true`、信任围栏）、7（`UgitBody`/`UGIT_TABS`/三个 chrome 共用同一 body、兼容类名）、9（版本一致）、10（21 门词典键集、`t` 是函数）、12（`useMemo` 依赖数组当帧求值；`pendingRowsOf` 模块级、不进依赖数组、无 TDZ）、14（`RAIL_SPECS`）、15（撤回句柄）、16（`WRITE_METHODS`）、17/18/19/20/21 均不触及；变更记录纪律由 D3 落实。
- **已知能力缺口与绕开方式**（非「后续阶段工作」）：①`UIPrimitives.FileTypeIcon` 可能缺失 → `FileTypeGlyph`（`:12671-12678`）返回 `null`，待提交行与变更行**同时**只剩状态字母，仍满足「完全一样」，不补 require（守不变量 1 白名单）；②`.dig-row-pending` 无专属 CSS → 由 `rowClass` 保留类名、高亮由 `dig-row-selected` 承载，不新增 CSS；③`PENDING_KEY` 可含已不在 `summary.changes` 的路径 → `pendingRowsOf` 最小 `{path}` 兜底，不丢行、不改 pathspec；④`scripts/layout-probe.mjs` 需干净 `DSH_HOME` + 发布版 CLI + 独立端口 → 本轮不新起隔离实例，由直驱纯函数 + 正则接线 + 既有探针断言兜底，如实标注未跑。
- **确证命令**：`grep -n 'pendingRowsOf\|rowClass\|pendingActions' src/client.js`；`sed -n '14971,15034p;15380,15412p' src/client.js`；`node --test tests/smoke.mjs`；`node scripts/ssr-check.mjs`；`openspec validate update-pending-row-parity --strict`。草稿 §2/§4 引用的 `15358-15379`、`14949-15001`、`15365` 是**实现前**行号（新增 22+11 行导致整体后移），符号名与所属模块才是权威。

## 边界、风险与回退

- **最坏后果与影响范围**：纯客户端渲染层，不写仓库、不发请求、不改 git index、不写 localStorage。最坏：①`pendingRowsOf` 取错条目/顺序 → 待提交行显示别的文件状态或顺序变化；②`pendingActions` 漏 `stopPropagation` → 点移出同时触发选中/开 diff（UI 层，不删文件）；③memo 漏补两 prop → 切区不重渲染；④`hideDir`/`statsDeferred` 未与 `entryRow` 对齐 → 多出目录段或刷新闪「权限」徽标。影响范围仅限**待提交区这一个分区的行渲染**；普通变更行、目录树、历史三栏、diff、宿主半不受影响（可选 prop 默认关闭）。
- **安全与权限**：不触及认证/授权/沙箱/凭据；`isTrusted(req)`（不变量 5）、`requireAbsolute`/`requireRef`/`requireRelativePath`（不变量 3）、`confirm:true`（不变量 4）、`WRITE_METHODS`（不变量 16）全部不动；D2 明确不在待提交行渲染 stage/discard，避免绕过确认链路。`pendingRowsOf` 只读集合与数组，无 I/O、无 localStorage 写入、无 eval（smoke 的 `new Function` 是既有测试手法，不进运行时代码）。
- **回退与不可逆部分**：`git revert` 本次提交可完整回退；无数据格式迁移、无已发布接口语义变更、无不可逆部分。**唯一外部可见行为变化**是待提交行的视觉与信息（这本身是 req/2 的目标），回退代码 + 页面刷新即可恢复；`PENDING_KEY` 里用户标记不受影响。
- **已知遗留风险**：①用户实例仍是旧包（影响：不重装/刷新就看不到三项修复；建议按 §1.2 由用户自己操作）；②`layout-probe` 真机探针未跑（影响：真实宽/窄 chrome 下无截图证据；建议具备隔离实例时补跑，本轮以直驱纯函数 + 正则 + 既有探针断言兜底并如实标注）；③`npm test` 的 `tests/api.test.mjs:647 pull defaults to merge` 既有基线失败（`git-failed` vs `pull-diverged`，与本次无关；不要为让它变绿改宿主 pull 语义）；④`FileTypeIcon` seed 降级（两区一致，符合需求）；⑤兜底条目无状态/统计（这类路径在「变更」列表本就不存在，属合理边界，保留标记符合 `fadcd0f` 语义）。
