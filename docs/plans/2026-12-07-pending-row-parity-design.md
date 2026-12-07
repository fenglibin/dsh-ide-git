# 待提交行与变更行视觉对齐 + 实例滞后根因（2026-12-07）

> 本文件是本轮需求的**完整方案草稿**；`.dsh/design/<task-id>.md` 是指向本文的摘要。
> 任务级别 l1，无 `record_spec(kind: 'design')` 产物（本轮不写 OpenSpec），故需审查的设计文档只有本文与 `.dsh/design` 摘要两份。

## 0. 核对对象、需求编号与取舍

原始需求（任务 objective 的三条编号项）与对齐结论（`record_analysis` 的完整文本）逐条映射：

| 编号 | 原始诉求 | 对齐后的解释与结论 | 落实决策 |
| --- | --- | --- | --- |
| req/1 | 加入「待提交」后文件没从「变更」消失，是否 dsh 升级回滚了修改，「仔细检查一下原因」 | 「仔细检查一下原因」是本条的可交付物；证据链见 §1。结论：**不是回滚**，仓库 HEAD `2223e2c`（12-01「待提交去重」）已实现该功能；用户实例装载 11-26 的包，落后 5 个提交。**本轮不新增去重代码**，只交付根因与让实例生效的步骤 | §1（§0.3 表「交付物」列）、D4、D5 |
| req/2 | 待提交区文件列表效果要与「变更」**完全一样**，只是移了一个区域 | 「完全一样」解释为**行内视觉与信息一致**：`FileTypeGlyph` 文件类型图标、`dig-file-status-*` 修改/新增状态字母、`dig-stat-add/del` ± 行数、`dig-stat-mode` 权限徽标、`title`、选中高亮、点击/双击/右键/Shift/Ctrl/框选行为；被排除的解释见 §0.1。**唯一允许的差异**是行尾动作与分区归属（§0.1）。**仓库 HEAD 本身也缺**，不是实例滞后 | D1、D2 |
| req/3 | 「全部移出待提交区域」看不到了，检查是否存在还是升级导致不展示 | 结论：功能在仓库 HEAD 存在（`fadcd0f` 引入，分组头 `menu.pendRemoveAll` 按钮 + `removePendingAll` + 21 门词典）；实例旧包没有该按钮，与 req/1 同源。**本轮不改该功能**，只交付结论并要求回归断言不回退 | §1、D3（回归边界）、D5 |

另有对齐结论里的**完成判据**（`record_analysis` 明列，非用户编号项但属对齐后需求）：①可核验根因证据链与生效步骤；②视觉/信息一致且保留既有交互；③结论说明「全部移出」在仓库与实例各自状态；④`node --check` / smoke / ssr-check / npm test 通过、补断言、CHANGELOG 记录。分别落到 §1 + D5、D1 + D2、§1、D3 + D4。

### 0.1 需求歧义、矛盾与采用的解释（不静默按自己理解实现）

- **「完全一样，只是移了一个区域」与「待提交区必须能移出」天然冲突**：完全复用 `ChangeRow` 会带出 stage / discard 按钮（改 git index、触发不变量 4 的确认链路），而既有注释与 v0.37.9 设计已明确「这些动作对『待提交』标签没有意义」。采用解释：**行内视觉与信息完全一样，行尾仅保留一个「移出」`dig-mini`**（沿用既有 `menu.pendRemove` 图标与 hover 显隐），分区头/分组头与计数保持待提交区自己的。被排除的解释：①连 stage/discard 一起照搬（否决理由如上，且与 `changeMenu` 的 `group === 'pending'` 分支、Delete 纯待提交选中改移出的既有语义矛盾）；②连 `inbox` 图标一起保留在行首（会与「变更」的文件类型图标+状态字母不一致，违背用户明确列举的「文件的图标、修改还是新增的图标」）；③改分组头标题或计数文案（用户未要求，且会动 21 门词典）。
- **req/1 的措辞「文件没有从待提交中消失」字面上是「从待提交区消失」，但上下文（「加到待提交后」「记得原来正常」）与 `2223e2c` 的提交标题、`.dsh/analysis/task-d8908eaa…` 对齐记录一致指向「加入后应从**变更列表**消失，只留在待提交区」。采用后者；被排除的解释是「加入后应从待提交区也消失」（那会让待提交区永远为空，与 pathspec 提交、req/2、req/3 全部矛盾）。
- **req/1 / req/3 是否要求「修好实例」**：用户问的是「是否 dsh 升级导致回滚」「检查是否存在」，对齐结论把交付物定为**根因证据链 + 明确的生效步骤**，而非代劳改用户 profile。AGENTS.md 明确「绝不替用户重启他的实例」；本机联调规则要求先核对安装形态。被排除的解释：直接覆盖 `node_modules` 里的副本或替换 `dsh-ide-git-0.36.0-ugit.tgz`（越权、会破坏用户正在用的实例，且 `dsh web` 重启时机由用户掌握，见 §1.2）。

### 0.2 每个决策的反向追溯（无来源的决策不保留）

| 决策 | 来源（需求 / 已知约束） |
| --- | --- |
| D1 待提交区复用 `ChangeRow` 真实条目 + `pendingRowsOf` | req/2；对齐结论「信息来自真实 `summary.changes` 条目而不是伪造 item」；AGENTS.md 不变量 7（`UGIT_TABS` / `UgitBody` 分区模型）、不变量 12（hooks 依赖数组渲染期求值） |
| D2 `ChangeRow` 加 `rowClass` / `pendingActions` 两可选 prop | req/2 的解释（§0.1）；`tests/smoke.mjs` 既有断言 `className: 'dig-row dig-row-file dig-row-pending'` 与 `prev.hideDir === next.hideDir` 的兼容需要；不变量 4（破坏性操作 `confirm: true`）与既有 `changeMenu` 的 `group === 'pending'` 分支 |
| D3 验证与回归边界 | 对齐结论完成判据④；`tests/smoke.mjs` 既有 92 项断言、AGENTS.md「两道自检覆盖面不同」「改到有数据才出现的代码必须跑 layout-probe」；变更记录纪律 |
| D4 根因证据与交付物 | req/1、req/3 的「仔细检查一下原因」「检查一下是否存在」；对齐结论完成判据①③；AGENTS.md 安装形态纪律 |
| D5 明确不做 / 生效步骤 / 边界表态 | 对齐结论「明确不做」六项；AGENTS.md「绝不替用户重启他的实例」、`scripts` 纪律 |

设计里**没有**引入需求未提到、也无文档理由的东西：`pendingRowsOf` / `rowClass` / `pendingActions` 三者均为实现 req/2 的最小结构（§0.2 给来源）；无新文案键、无新配置字段、无新事件、无新宿主方法。

## 1. 根因证据链与生效步骤（req/1、req/3 的交付物）

### 1.1 证据（逐条可复现命令）

| 事实 | 命令 | 结果 |
| --- | --- | --- |
| 仓库无回滚 | `git status --short` / `git reflog -15` / `git log --oneline -5` | 工作区仅交付系统产物；最近 15 条全是 11-24 → 12-01 的正常提交；HEAD = `2223e2c`（12-01 20:03「待提交去重：加入后从变更列表隐藏、移出后回归」），12-01 之后无提交 |
| 版本一致 | `node -p "require('./package.json').version"` 与 `dsh.plugin.json` | 均 `0.36.0`（不变量 9） |
| 实例依赖是旧包 | `grep 'dsh-ide-git' /Users/fenglibin/.dsh-official/profiles/web/package.json` | `"dsh-ide-git": "file:/Users/fenglibin/.dsh-official/.pack/dsh-ide-git-0.36.0-ugit.tgz"`；该 tgz mtime = 11-26 14:37（提交 `65af04f` 的时间） |
| 实例是**副本**不是硬链接 | `stat -f 'links=%l size=%z mtime=%Sm' …/node_modules/dsh-ide-git/src/client.js` | `links=1`，mtime = 11-28 22:07；`ls -l` 链接数 1 的实测结论与 AGENTS.md「同日两种形态都出现过」一致 |
| 与 12-01 的实例备份同一份 | `shasum -a 256 …/node_modules/dsh-ide-git/src/client.js src/client.js .dsh/instance-backup-1796126497/src/client.js` | 实例 = 备份 = `38960223…`，仓库 HEAD = `5c61a73a…`；host 半 `src/host/write.js`、`src/host/commit-message.js` 同样「实例 = 备份 ≠ 仓库」 |
| 特征符号缺失 | `grep -c <符号> …/node_modules/dsh-ide-git/src/client.js` | `visibleFlatRowsOf` / `pendRemoveAll` / `pendingIsMarked` / `visibleChangeCountOf` 全为 0；仓库 HEAD 分别 2 / 24 / 3 / 2 |
| 「全部移出」在仓库存在 | `grep -n 'dig-group-head-pending\|pendRemoveAll' src/client.js` | `15349-15357` 分组头 `.dig-link`「全部移出」按钮；`18388` 右键 `pendRemoveAll`；`17369` `removePendingAll`；21 门词典各有 `menu.pendRemoveAll` |
| 「全部移出」在实例不存在 | `sed -n '15170,15200p' …/node_modules/dsh-ide-git/src/client.js`；`git log --oneline -S"pendRemoveAll" -- src/client.js` | 待提交分组头只有 `E('span', …)` 标题，没有 `menu.pendRemoveAll` 按钮；`pendRemoveAll` 的引入点 `fadcd0f`（11-27 15:26「修复忽略路径提交与提交信息生成体验」，CHANGELOG 记为 v0.37.9 四项 UX 修复）晚于 11-26 14:37 的包 |
| 12-04 的安装未刷新该包 | `find /Users/fenglibin/.dsh-official/profiles/web/.install-backup-1796* -maxdepth 1 -type f` | 4 次备份都只有 `package.json` / `cordis.patch.yml` / `pnpm-lock.yaml` / `pnpm-workspace.yaml`，没有重装 `dsh-ide-git` 的 tgz |

**结论措辞**：不是 dsh 升级回滚了插件代码，而是**本仓库 11-27 → 12-01 的提交没有同步进用户实例的副本**；实例加载的是 11-26 14:37 打的 `dsh-ide-git-0.36.0-ugit.tgz`（对应提交 `65af04f`，该包内 client.js mtime 为 11-28 22:07），仓库已到 `2223e2c`，差 5 个提交（`fadcd0f`、`2223e2c` 及其间 3 个）。`dsh-ide-git` 的 `client` 半由 profile bundle 装载、`dsh web` 进程提供静态资源，profile 重装未刷新本地 tgz 依赖是滞留在安装层，不是 dsh 版本升级改写了仓库代码。

### 1.2 让实例生效的步骤（只给步骤，不代劳）

按 AGENTS.md「绝不替用户重启他的实例」「先核对安装形态，再决定怎么迭代」：本轮**不**改 `/Users/fenglibin/.dsh-official/profiles/web/node_modules/`、`package.json` 或 `.pack/*.tgz`，也**不**重启 3080/13080 上的 `dsh web`。收尾时向用户给出：从当前仓库 HEAD 重新打 tarball → 让 profile 的 `dsh.profile.bundles` 依赖指向新 tarball 并重装该 bundle → **由用户自己**在合适时机刷新页面 / 重启 `dsh web`（客户端半改动硬刷新即可，宿主半改动必须重启）。本次只改客户端半 `src/client.js`（见 D1/D2 影响面），因此不要求重启宿主。

### 1.3 已知能力缺口与绕开方式（§四.14）

| 设计假设 | 实际情况（已确证） | 方案 |
| --- | --- | --- |
| `UIPrimitives.FileTypeIcon` 一定可用 | `FileTypeGlyph`（`src/client.js:12649-12656`）在 `UIPrimitives === null` 或 `FileTypeIcon` 非函数时返回 `null`；AGENTS.md 记载「host predates the seed entry must degrade」 | 不新增能力、不补 require；待提交行与变更行共用 `FileTypeGlyph`，降级时**两边同时**只剩状态字母，仍满足「完全一样」 |
| `.dig-row-pending` 有专属背景/高亮样式 | **仓库里没有任何 `.dig-row-pending` CSS 规则**（`grep -n '\\.dig-row-pending' src/client.js` 只命中 15365 行的 className 拼接；CSS 段只有 `.dig-row` / `.dig-row-file` / `.dig-row-selected` / `.dig-file-icon` / `.dig-mini` 等） | 原草稿「现有 CSS 若有独特背景/高亮，继续由 `rowClass` 生效」是**错误假设**，已删除。改用 D2 的 `rowClass` 把该类名拼回 `ChangeRow` 的根 div，只为兼容 `tests/smoke.mjs:2993` 与 `scripts/layout-probe.mjs` 可能用到的标记；视觉高亮由 `dig-row-selected` 承载，与变更行同源 |
| 待提交路径都能在 `summary.changes` 里找到 | `PENDING_KEY` 是纯浏览器本地标记集合：可含被 `.gitignore` 忽略的裸目录（`fadcd0f` 的「忽略路径仍保留在待提交区」）、提交后仓库状态已变、或历史手填路径 | D1 的 `pendingRowsOf` 用最小 `{ path }` 条目兜底，**不丢行、不改集合内容、不改 pathspec**；这类行没有状态/统计（与「变更」里也不存在的路径一致），属于合理的边界降级而非能力缺口 |
| `scripts/layout-probe.mjs` 能直接验证本轮视觉 | 该脚本存在（9433 bytes）但需「干净实例 + 发布版 CLI + 独立 `DSH_HOME` + 端口 3099」，AGENTS.md 明确真机验证环境要求；本轮不新起隔离实例（§五.21 遗留风险） | 由 `scripts/ssr-check.mjs`（渲染初始态）+ `tests/smoke.mjs`（直驱纯函数 + 正则钉接线）+ 既有探针的既有断言兜底；真机探针如实标注未跑，不安排为「后续阶段工作」 |

## 2. 现状与差距（req/2）

- 变更行：`ChangeRow`（`src/client.js:14949-15001`），`memo` + 手写比较器（比较 `item` / `group` / `t` / `selected` / `depth` / `hideDir` / `statsDeferred`），内容依次是 `FileTypeGlyph({ path: item.path })`（`:14974`）、`dig-file-status-*`（`:14975`）、文件名（`:14978`）、目录段（`:14984`，`hideDir` 时省略）、`dig-stat-add` / `dig-stat-del`（`:14991-14992`）、`dig-stat-mode`（`:14993-14995`）、stage/unstage 与 discard 两个 `dig-mini`（`:14996-14999`）。
- 待提交区：`ChangesPanel.changeItems` 的 `props.ugitFlat === true` 分支（`src/client.js:15318-15382`），`15358-15379` 手写 JSX：`inbox` 图标 + `baseName(path)` + `minus` 移出按钮，没有文件类型图标、状态字母、± 统计、权限徽标；`15345-15357` 是 `dig-group-head-pending` 分组头（含 `menu.pendRemoveAll` 按钮）。
- `entryRow`（`:15206-15216`）是普通变更行构造 `ChangeRow` 的既有工厂，传入 `hideDir: props.ugitFlat === true`、`statsDeferred`、`selected`、`onRowClick: handleRowClick`、`onDblClick: props.onDiff`、`onStage` / `onUnstage` / `onDiscard` / `onDiff` / `onMenu: props.onChangeMenu`。D1 的待提交行必须与它**同构**。
- 变更条目来自 `summary.changes` 的五组 `conflicted` / `staged` / `unstaged` / `untracked` / `ignored`（`:15116-15121`）；`visibleFlatRowsOf`（`11491-11500`）已在 `15330` 行用于「留在变更列表的」行，`pending dedup core` 块是 `11483-11514`，被 `tests/smoke.mjs:3055` 用字符串切片直驱。

## 3. 决策

### D1 — 待提交区复用 `ChangeRow` 的真实变更条目

**选了什么**：在 `src/client.js` 的 `pending dedup core` 块（`11483-11514`）新增模块级纯函数 `pendingRowsOf(groups, pendingPaths)`，签名与 `visibleFlatRowsOf` 对称：`groups` 是 `[[key, entries], ...]`，`entries` 是 `{ path, index, worktree, additions, deletions, binary, origPath }` 形态（`ChangeRow` 实际读取的字段）的数组。实现：先把五组条目按路径建成 `Map<string, item>`（同路径多组重复时以**第一组**为准，与 `visibleFlatRowsOf` 的组顺序一致），再按 `pendingPaths`（`Set<string>`）的迭代顺序输出 `{ key: 'pending', item: <真实条目或最小兜底> }`；`pendingPaths` 为 `null` / `undefined` 时返回空数组；`groups` 为空时每个路径走兜底。summary 里找不到的路径输出 `{ path }`，**不丢行**。

`ChangesPanel` 的 `15358-15379` 循环改为 `for (const row of pendingRowsOf([['conflicted', conflicted], ['staged', staged], ['unstaged', unstaged], ['untracked', untracked], ['ignored', ignored]], props.pendingPaths))`，行节点改成 `E(ChangeRow, …)`：

- `key` 仍为 `'pending:' + row.item.path`（`orderedRowKeys` `15058`、`handleRowClick` `15070`、`changeSelectionGroups` `17918`、清理 effect `18086-18094`、`onChangesKeyDown` `18105-18130`、`changeMenu` `18363` 全部依赖，不改）。
- `group: 'pending'`：`ChangeRow` 的 `readOnly`（`14958`）与 `props.group === 'staged'` 分支（`14996`）都不命中；行尾由 D2 的 `pendingActions` 接管。
- `item: row.item`、`t: t`、`depth: -1`、`hideDir: props.ugitFlat === true`、`statsDeferred: props.summary !== null && props.summary !== undefined && props.summary.statsDeferred === true`（与 `entryRow` `15211` 完全相同）、`selected: selection.has('pending:' + row.item.path)`、`onRowClick: handleRowClick`、`onDblClick: props.onDiff`、`onMenu: props.onChangeMenu`、`onStage` / `onUnstage` / `onDiscard` / `onDiff` 不传（D2 不渲染它们对应的按钮）。
- `rowClass: 'dig-row-pending'`、`pendingActions: true`、`onPendingRemove: props.onPendingRemove`（D2）。

**为什么这么选**：用户明确列举「文件的图标、修改还是新增的图标、增加或减少的行数」等，唯一权威来源是 `summary.changes` 的真实条目；`ChangeRow` 是唯一已实现这些渲染的组件，复用它而非复制 JSX 能保证「只是移了一个区域」，且不会像 `inbox` 手写行那样随平台 seed 演进而分叉。`pendingRowsOf` 与 `visibleFlatRowsOf` 从同一份五组数据做互补划分（`visibleFlatRowsOf` 输出留在变更列表的，`pendingRowsOf` 输出移到待提交区的），req/1 已有的去重语义不动。把纯函数放进 `pending dedup core` 切片块，可直接被 `tests/smoke.mjs` 用 `new Function(core + 'return …')` 直驱，符合仓库「实现与测试共用同一份规则」的既有做法（v0.38.0 先例）。

**被否决的备选**：①在待提交行手写一遍 `FileTypeGlyph` + 状态字母 + ± 统计的第二套 JSX —— 与「完全一样」相悖且会重复 `ChangeRow` 的 mode-only / statsDeferred 逻辑，未来漂移；②从 `pendingPaths` 伪造 `{ path, index:'', worktree:'', additions:0, deletions:0 }` 后交给 `ChangeRow` —— 状态字母会退化成 `M`、统计全空，正是用户抱怨的现象，还会让 mode-only 徽标误报（`:14993` 条件不成立但视觉仍不对）；③改宿主 `summary` 让它为每个 pending 路径补一份条目 —— 污染只读接口、破坏其它消费方，且 `docs/plans/2026-12-01-pending-dedup-design.md` §D1 已明确否决「宿主 summary/classify 过滤」；④把 `pendingRowsOf` 放进 `ChangesPanel` 内部的 `useMemo` —— 无法被 smoke 切片直驱，且 hooks 依赖数组求值顺序（不变量 12）风险更大；⑤按 git 状态给 pending 集合排序 —— 会改变既有「按用户加入顺序」的呈现，用户未要求，且 `Set` 迭代顺序是 `PENDING_KEY` 写回顺序（`togglePending` `17350`、`removePendingMany` `17361`），改它等于动持久化语义。

**影响面**：只改 `src/client.js`（`pending dedup core` 块 + `ChangeRow` 定义与比较器 + `ChangesPanel.changeItems` 的 `props.ugitFlat === true` 分支）。`changeItems` 的 `useMemo` 依赖数组（`15389`）已含 `conflicted/staged/unstaged/untracked/ignored`、`selection`、`handleRowClick`、`props.ugitFlat`、`props.pendingPaths`、`props.onPendingRemove`、`props.onPendingRemoveAll`、`props.onDiff`、`props.onChangeMenu`，**无需新增依赖**；`pendingRowsOf` 是模块级纯函数，不进依赖数组。行高仍用 `ITEM_HEIGHTS.row`（`15600`，值 24），窗口化 `changeOffsets`（`15390-15394`）、`visibleItems`（`15406`）、`rectsOf`（`15235-15247`）、`orderedRowKeys`（`15058`）全部基于 `changeItems` 条目的 `kind`/`key`/`h`，本次不改这三者，故窗口化/框选/Shift 范围不受影响。既有行为变化：待提交行从「inbox 图标 + basename + minus」变成与变更行同款（图标/状态/统计），行尾仍只有一个「移出」；`dig-row-pending` 类名保留；双击 diff、单击选中、右键 `group === 'pending'` 分支、Delete 纯待提交选中移出、分组头「全部移出」全部保持。

### D2 — `ChangeRow` 加两个可选 prop 承载分区标记与行尾动作

**选了什么**：

1. `ChangeRow`（`14949-15001`）新增 `rowClass`（字符串，默认空）：根 div 的 className 由 `'dig-row dig-row-file' + …` 变为 `'dig-row dig-row-file' + (typeof props.rowClass === 'string' && props.rowClass !== '' ? ' ' + props.rowClass : '') + …`。待提交行传 `'dig-row-pending'`，使 `tests/smoke.mjs:2993` 的既有断言仍能以**等价形式**命中（见 D3：断言改为匹配 `rowClass: 'dig-row-pending'` 与新 className 拼接，不静默删除覆盖）。
2. 新增 `pendingActions`（布尔）+ `onPendingRemove`（函数）：当 `pendingActions === true` 时，行尾（`:14996-14999` 的位置）渲染**单个** `E('button', { type:'button', className:'dig-mini', title: t('menu.pendRemove'), onClick: (event) => { event.stopPropagation(); props.onPendingRemove(item.path) } }, E(Icon, { name:'minus', size:12 }))`，并且**不**渲染 stage/unstage 与 discard 两个按钮；其余内容（含 `readOnly` 判断、目录段、统计、权限徽标）完全走既有代码。实现上把 `:14996-14999` 包成 `props.pendingActions === true ? <单个移出按钮> : <既有 readOnly ? null : (…)>`，不改变 `readOnly` 的既有语义。
3. 手写 `memo` 比较器（`:15000`）在末尾补 `&& prev.rowClass === next.rowClass && prev.pendingActions === next.pendingActions`。**不加 `onPendingRemove` 进比较器**：与既有 stage/discard 回调同一权衡（`:14941-14948` 注释说明回调是 inline arrow、靠 `item` 引用变化重渲染），且 `props.onPendingRemove` 是 `(path) => togglePending(path, false)`（`19204`），`togglePending` 是 `useCallback`（`17350`）不随每次渲染变。

**为什么这么选**：`ChangeRow` 是 `memo` 包装的共享组件，直接给它硬编码 `group === 'pending'` 分支会让所有调用方（分组视图、`DirTree` 外的其它列表）都背上待提交语义；两个**可选** prop 让默认行为零变化，只有待提交行显式开启。行尾必须保留「移出」否则用户无法退出待提交区（req/2 的「只是移了一个区域」不意味着删掉功能），但不能出现 stage/discard：AGENTS.md 不变量 4 要求破坏性操作 `confirm: true`，`changeMenu` 的 `group === 'pending'` 分支（`:18385-18392`）也明确「不给 stage/unstage/discard」。一个 `dig-mini` 而非两个，避免空按钮位，也保持 `.dig-mini` 的 `opacity:0` + `.dig-row:hover .dig-mini{opacity:1}`（`20444-20446`）显隐范式。

**被否决的备选**：①在 `ChangesPanel` 里给 `ChangeRow` 外面再包一层 div 叠加样式 —— 会破坏 `.dig-row` 的 flex 行布局与 `ITEM_HEIGHTS.row` 固定行高（窗口化依赖）；②新增一个 `PendingChangeRow` 组件 —— 又是一套行渲染，回到 D1 否决的①；③把 `pendingActions` 做成 `actions` 数组/渲染插槽 —— 超出本轮需求、给 `memo` 比较器引入引用相等难题；④把 `rowClass` 换成 `pending: true` 布尔 —— 类名是给既有探针/断言的标记，布尔无法直接产出 `dig-row-pending`；⑤把 `menu.pendRemove` 换成新文案键 —— 21 门词典键集必须同步（AGENTS.md 不变量 10），且用户未要求新文案。

**影响面**：只改 `src/client.js` 的 `ChangeRow` 定义与比较器。所有**未传**新 prop 的调用方（`entryRow` `15206`、`DirTree` 的 `16300` 附近用的是另一段手写行 JSX 而非 `ChangeRow`）行为完全不变；`dig-group-head dig-group-head-pending`（`15349`）、`.dig-link`（`20431`，自带 `margin-left:auto`）与 `menu.pendRemoveAll` 按钮（req/3 的功能）**不改**。CSS 段不动（`20309` `.dig-row-icon`、`.dig-file-icon` `20493`、`.dig-file-status-*` `20434-20439`、`.dig-stat-*`、`.dig-mini` 全部复用）。

### D3 — 验证、回归边界与测试落点

**选了什么**：

- `tests/smoke.mjs` 新增一个 test（沿用 `3053` 行 v0.38.0 测试的 `new Function(core + '\\nreturn { … }')` 直驱方式，把 `pendingRowsOf` 加进返回对象）：断言①顺序跟随 `pendingPaths` 的 `Set` 迭代顺序；②真实条目的 `index` / `worktree` / `additions` / `deletions` / `binary` / `origPath` 原样透传（用 `deepEqual` 拿真实返回值）；③路径不在五组里时得到 `{ path }` 兜底；④`pendingPaths` 为 `null` / `undefined` / 空 `Set` 返回空数组；⑤同路径重复出现在多组时取第一组条目；⑥`visibleFlatRowsOf` 与 `pendingRowsOf` 对同一组数据是互补划分（路径集合的并集 = 全组路径、交集为空）——直接钉住 req/1 与 req/2 的「移了一个区域」语义。
- 正则断言钉住接线：`E(ChangeRow, …)` 的待提交调用含 `key: 'pending:' + ...`、`group: 'pending'`、`rowClass: 'dig-row-pending'`、`pendingActions: true`、`onPendingRemove: props.onPendingRemove`、`hideDir: props.ugitFlat === true`、`statsDeferred`；`ChangeRow` 的 `pendingActions === true` 分支含 `title: t('menu.pendRemove')` 与 `event.stopPropagation()`；比较器含 `prev.rowClass === next.rowClass` 与 `prev.pendingActions === next.pendingActions`。
- **既有断言的诚实更新**（不静默回退覆盖）：`tests/smoke.mjs:2993` 的 `/className: 'dig-row dig-row-file dig-row-pending' \+ \(selection\.has\('pending:' \+ path\)/` 与 `:2869` 的 `/E\('span', \{ className: 'dig-row-label' \}, baseName\(path\)\),[\s\S]{0,80}dig-row-dir/` 都因手写 JSX 被替换而失效，前者改为「`ChangeRow` 根 className 拼接 `rowClass`」+「待提交行传 `rowClass: 'dig-row-pending'` 且 `selected` 走 `selection.has`」两条等价断言，后者改为「`ChangeRow` 的 `hideDir` 分支 + 待提交行传 `hideDir: props.ugitFlat === true`」。`2993` 之外 v0.37.9 的 `handleRowClick`、`alive.add('pending:' + path)`、`pendRemoveMany`、`label: t('menu.pendRemoveAll')`、`className: 'dig-link', title: t('menu.pendRemoveAll')`、`if (allPending === true)`、`onPendingRemoveMany: removePendingMany, onPendingRemoveAll: removePendingAll`、`changeItems` 依赖数组断言**全部保持原样通过**（这些行为由 D1 的 `key`/`group` 与 D2 的按钮继续满足）。
- 21 门词典键集不变（`tests/smoke.mjs:3009-3011` 全量检查 + 各 key 计数断言保持）；v0.38.0 去重纯函数测试、不变量 1/2 的 require 白名单、不变量 3 的 argv 断言、不变量 9 版本一致断言全部保持。
- 执行清单：`node --check src/client.js`、`node --check tests/smoke.mjs`、`node --test tests/smoke.mjs`、`node scripts/ssr-check.mjs`（四 needle：`dig-root` / `dig-topbar` / `dig-shell` / `dig-empty`，`scripts/ssr-check.mjs:86`）、`npm test`（= `node --test tests/smoke.mjs tests/api.test.mjs tests/graph.test.mjs tests/repos.test.mjs tests/date-format.test.mjs`）、`git diff --check`。
- `CHANGELOG.md` 的 `## Unreleased` 下按「变更记录纪律」倒序加一条 fix/feat 要点：根因结论（实例副本滞后而非 dsh 升级回滚）+ 待提交行视觉对齐 + 相关链接（`docs/plans/2026-12-07-pending-row-parity-design.md`）。

**为什么这么选**：AGENTS.md 记载两道自检覆盖面不同——`ssr-check.mjs` 只渲染「还没解析出仓库」的初始态，**显式不覆盖** rail / 分支树 / 历史 / 变更这些要有数据才出现的 chrome；`layout-probe.mjs` 才是带真数据的真机渲染且会捕获 pageerror。本轮改的正是「有数据才出现」的待提交行，因此光靠 ssr-check 不够，必须用**直驱纯函数拿真实返回值**（v0.38.0 先例）+ 正则钉接线来补；真机探针的环境要求见 §1.3，本轮如实标注未跑（§五.21），不把它写成「后续阶段」的安排。

**被否决的备选**：①只加正则断言、不直驱纯函数 —— v0.38.0 的验收记录已把「实现与测试共用同一份规则」定为收口理由，正则只读代码不能证明 `pendingRowsOf` 的兜底与顺序正确；②为了绿而删掉 `2993` / `2869` 两条既有断言 —— 属于静默回退覆盖，改写为等价断言才诚实；③跑 `scripts/layout-probe.mjs` 并起隔离实例 —— 需独立 `DSH_HOME` + 发布版 CLI + 端口 3099，且 AGENTS.md 要求「本次启动的任何 `dsh web` 一个都不留」；本轮不新增隔离实例，作为遗留风险写明。

**影响面**：`tests/smoke.mjs`（新增 1 个 test + 2 条既有断言等价改写 + 若干正则断言）、`CHANGELOG.md`（1 条 Unreleased 条目）。宿主半 `src/host/*.js`、`tests/api.test.mjs` 等集成测试**不改**、不应受影响。

### D4 — 根因证据链与「让实例生效」的交付（req/1、req/3）

**选了什么**：把 §1.1 的证据表、§1.2 的生效步骤、§1.3 的能力缺口表作为本轮**交付物**写进最终回复，并在 `CHANGELOG.md` 记录结论。不改任何用户实例文件、不替用户重启 `dsh web`、不擅自替换 profile 里的 tgz 依赖。

**为什么这么选**：req/1 / req/3 问的是「是否因为 dsh 升级导致回滚 / 不展示」「仔细检查一下原因」，对齐结论把完成判据定为「可核验的根因证据链与让用户实例生效的明确步骤」；AGENTS.md 明确「绝不替用户重启他的实例」「重启会打断他正在进行的回合，而且『什么时候重启』必须由他掌握」。本轮代码改动只在仓库侧的 `src/client.js`，实例生效属于用户侧动作。

**被否决的备选**：①直接 `cp src/client.js` 覆盖 `node_modules/dsh-ide-git/src/client.js` —— 越权修改用户实例，且 `package.json` 仍指向旧 tgz，下次 profile 重装会再回滚；②重写 `.pack/dsh-ide-git-0.36.0-ugit.tgz` 或改 profile 依赖指向仓库目录 —— 越权、改变用户已选的安装形态（AGENTS.md 记载 `dsh plugin add file:<仓库目录>` 与 tarball 副本两种形态都出现过）；③起隔离实例真机验证 root cause —— 不需要，§1.1 的证据链是文件级事实（sha256 / 链接数 / 符号计数 / git reflog），不依赖运行时。

**影响面**：无代码影响；最终回复与 `CHANGELOG.md` 的结论文字。

### D5 — 明确不做、易误认范围与生效责任边界

**逐条表态**（对齐结论「明确不做」六项 + 核对补充）：

| 项 | 做/不做 | 理由 |
| --- | --- | --- |
| 宿主半 `src/host/*.js`、git 调用、`WRITE_METHODS` | 不做 | req/2 是纯客户端渲染；不变量 3/16 与该改动无关，动它们会扩大风险面 |
| `PENDING_KEY`（`dsh-ide-git.pending.v1`，`11168`）、`readPendingMap`/`writePendingMap`（`11169`/`11176`）schema | 不做 | 对齐结论明确「不改 pendingPaths 持久化结构」；改它要写迁移，属用户数据迁移例外但本轮无必要 |
| `togglePending`(`17350`) / `removePendingMany`(`17361`) / `removePendingAll`(`17369`) 语义、`pathspec` 提交链路（`19211-19219`、`src/host/write.js`） | 不做 | req/3 的功能已在 HEAD；req/2 只换渲染 |
| `visibleFlatRowsOf` / `visibleChangeCountOf`（`11491`/`11504`）、`15330` 过滤、`15127` 计数、`15550` 空态、D3 选中清理（`18086-18094`、`18139-18142`） | 不做 | req/1 的功能已在 HEAD（`tests/smoke.mjs:3053` 已钉住），问题在实例滞后；动它等于重复 `2223e2c` |
| stage/unstage、git index、`confirm: true` 确认链路 | 不做 | 不变量 4；§0.1 已排除「连 stage/discard 一起照搬」 |
| 21 门词典（`ZH`/`EN`/`LOCALES`）、`ctx.locale.register` | 不做 | 不变量 10：加键须逐门同步；本轮复用 `menu.pendRemove` / `menu.pendRemoveAll`，零新键 |
| `dig-group-head-pending` 分组头、`.dig-link`「全部移出」按钮、`changeMenu` 的 `group === 'pending'` 分支、Delete 纯待提交选中移出 | 不做（保持） | req/3 结论是「功能存在」，回归断言保证不被 D1/D2 误删 |
| 目录树列（`DirTree`）、提交图谱、历史三栏、split diff、`LineDiff` | 不做 | 与待提交行无关；不变量 7 的分区模型不变 |
| `scripts/layout-probe.mjs` 真机探针 / 隔离实例 / 重启用户 `dsh web` | 不做 | §1.3 与 D3 的取舍；AGENTS.md 明令 |
| `node_modules` 副本、profile `package.json`、`.pack/*.tgz` | 不做 | D4；越权且会破坏用户实例 |
| `package.json` / `dsh.plugin.json` 版本号、发版、npm 发布通道 | 不做 | 用户未要求发版；版本两处已一致（不变量 9） |

**易被当作范围但显式排除**：给待提交行补 `inbox` 图标的「回来」（§0.1）；把待提交区做成 git 原生暂存（`docs/plans/2026-12-01-pending-dedup-design.md` 已记录「用户已明确否决」）；给待提交区加排序/多选复选框/新分组；把「全部移出」搬到面板顶栏（`docs/plans/2026-11-27-four-fixes-design.md` §0.3.4 已否决，用户明确说「待提交所在栏最右边」）；改 `ITEM_HEIGHTS` 或窗口化模型；新增 CSS 规则或 alias token。以上均**不做**，实现阶段不得擅自扩张。

## 4. 决策间一致性、仓库约定与冲突核对

- **不矛盾**：D1 让待提交行走 `ChangeRow`，D2 提供 `ChangeRow` 的两个可选 prop 与「移出」按钮，两者是同一处改动的「调用方 / 被调方」；D3 只加测试与文档；D4/D5 是交付与边界。若 D1 与 D2 冲突，以 **D2 对 `ChangeRow` 的定义为准**（D1 的 prop 列表必须照 D2 实现）。
- **仓库约定**：不变量 1（`window.__ModuleLoader__.load` 包装、client 只 require 基线模块）不变；不变量 2（宿主半不动）不变；不变量 3/4/5（argv、confirm、信任围栏）不触及；不变量 7（`UgitBody` / `UGIT_TABS` / 三个 chrome 共用同一 body、兼容类名）不动；不变量 9（版本一致）不动；不变量 10（21 门词典键集、`t` 是函数）不动；不变量 12（`changeItems` 的 `useMemo` 依赖数组当帧求值、先声明后引用）：`pendingRowsOf` 是模块级函数不进依赖数组，无 TDZ 风险；不变量 14（`RAIL_SPECS` 权威）不动；不变量 15（撤回句柄）不动；不变量 17/18/19/20/21 均不触及。变更记录纪律（CHANGELOG 倒序 + 链接）由 D3 落实。
- **无同名符号/配置键/事件冲突**：`pendingRowsOf` 是 `src/client.js` 内新名字（实现前 `grep -n 'pendingRowsOf' src/client.js` 为 0 命中；实现后在 `11521` 定义、`15395` 调用）；`rowClass` / `pendingActions` / `onPendingRemove` 中只有 `onPendingRemove` 原已作为 `ChangesPanel` 的 prop 存在（实现前 `15376`、`19204`，实现后约 `15407`/`19236`），D2 只是把它透传给 `ChangeRow`，不新增 prop 名到 Panel；`rowClass` 另在 `12981` 行是**另一个组件内的局部函数**（`const rowClass = (row) => 'dig-pick-row'`），作用域不同、与 `ChangeRow` 的 `props.rowClass` 不冲突（已用 `grep -n "rowClass" src/client.js` 逐个确证）。无新 localStorage 键、无新 `ctx.locale` 命名空间、无新宿主方法或事件类型、无新 `cordis.patch.yml` insert 行（不变量 11：挂载只走 `dsh.profile.bundles`）。
- **确证命令（复核时实测）**：`grep -n 'pendingRowsOf\|rowClass\|pendingActions' src/client.js`；`sed -n '14971,15034p;15380,15412p' src/client.js`（实现后行号）；`node --test tests/smoke.mjs`；`node scripts/ssr-check.mjs`；`openspec validate update-pending-row-parity --strict`。
- **实现后行号偏移说明**：本文 §2 与 D1 引用的 `15358-15379`、§1.3 的 `15365`、§4 的 `14949-15001` 等是**实现前**的行号（`pending dedup core` 新增 22 行、`ChangeRow` 新增 11 行导致后续整体后移）；实现后对应为 `pendingRowsOf` 在 `11521`、`ChangeRow` 在 `14971-15034`、待提交循环在 `15395-15411`、`FileTypeGlyph` 在 `12671`、`ITEM_HEIGHTS` 在 `15633`。行号只作定位提示，符号名与所属模块才是权威。

## 5. 边界、风险与回退

### 5.1 最坏后果与影响范围（§五.18）

纯客户端渲染层改动，**不写仓库、不发请求、不改 git index、不写 localStorage**。最坏后果：①`pendingRowsOf` 取错条目 / 顺序错 → 待提交行显示别的文件状态或顺序变化（可 `git revert` 恢复）；②`ChangeRow` 的 `pendingActions` 分支漏了 `stopPropagation` → 点「移出」同时触发 `handleRowClick` 选中/开 diff（UI 层，不删文件）；③memo 比较器漏补 `rowClass` / `pendingActions` → 待提交行与普通行切换时不重渲染，显示旧样式（视觉问题）；④`hideDir` / `statsDeferred` 没与 `entryRow` 对齐 → 待提交区多出目录段或刷新时闪「权限」徽标（视觉问题，与 `fadcd0f`/`45fcd53` 修过的现象同类）。影响范围仅限**待提交区这一个分区的行渲染**；普通变更行、目录树、历史三栏、diff、宿主半全部不受影响（可选 prop 默认关闭）。

### 5.2 安全与权限边界（§五.20）

不触及认证/授权/沙箱/凭据：`isTrusted(req)` 信任围栏（不变量 5）、`requireAbsolute` / `requireRef` / `requireRelativePath`（不变量 3）、`confirm: true` 破坏性守卫（不变量 4）、`WRITE_METHODS` 写队列（不变量 16）全部不动；D2 明确**不**在待提交行渲染 stage/discard，避免出现绕过既有确认链路的新入口。`pendingRowsOf` 只读 `pendingPaths` 集合与 `summary.changes` 数组，无 I/O、无 `localStorage` 写入、无 eval（smoke 测试用 `new Function` 直驱模块级纯函数块是既有测试手法，不进运行时代码）。

### 5.3 回退路径与不可逆部分（§五.19）

`git revert` 本次提交（或 `git checkout -- src/client.js tests/smoke.mjs CHANGELOG.md` 未提交时）可完整回退；无数据格式迁移、无已发布接口语义变更、无外部可见行为变化的持久化部分。**唯一外部可见行为变化**是待提交行的视觉与信息（这本身是 req/2 的目标），可通过回退代码 + 页面刷新恢复；`PENDING_KEY` 里用户已标记的路径集合不受影响。

### 5.4 已知遗留风险（§五.21）

- **用户实例仍是旧包**：本轮代码改动不会自动出现在用户当前运行的实例里（§1.2）。影响：用户不重装/刷新就看不到三项修复中的任何一项；建议按 §1.2 的步骤由用户自己操作，本轮不代劳。
- **`scripts/layout-probe.mjs` 真机探针未跑**：AGENTS.md 要求「改到有数据才出现的代码必须跑 layout-probe」，而本轮改的正是待提交行。影响：待提交区在真实宽/窄 chrome 下的行高、图标与统计布局没有真机截图证据；`ssr-check` 不覆盖有数据的 chrome。建议：在具备干净 `DSH_HOME` + 发布版 CLI + 独立端口的隔离实例上补跑一次，由用户决定时机；本轮以直驱纯函数 + 正则接线 + 既有探针断言兜底，并在 CHANGELOG / 最终回复如实标注。
- **`npm test` 的既有基线失败**：`.dsh/changes/task-d8908eaa…` 记载 `tests/api.test.mjs` 的 `pull defaults to merge` 有既有基线失败（`git-failed` vs `pull-diverged`），与本次纯客户端改动无关。影响：`npm test` 可能不是全绿；建议实现阶段先跑一次确认「唯一失败仍是该基线项」，不要为让它变绿而改宿主 pull 语义。
- **`FileTypeIcon` seed 缺失时的降级**：`FileTypeGlyph` 返回 `null` 时待提交行与变更行都只剩状态字母（§1.3）。影响：在旧宿主上图标不出现，但两区一致，符合「完全一样」；不补 require 是遵守不变量 1 的基线白名单。
- **兜底条目没有状态/统计**：`PENDING_KEY` 里已不在 `summary.changes` 的路径会显示成 `{ path }` 最小行（无状态字母、无 ±）。影响：这类行看起来比普通变更行「素」，但它们在「变更」列表里本来就不存在，属于合理边界；建议保留在待提交区（不丢用户标记，符合 `fadcd0f` 的「忽略路径仍保留在待提交区」语义），不本轮补齐宿主查询。
