# 历史提交「文件变更列表」右边界可拖宽/拖窄设计

日期：2026-12-21
任务：`task-7432eeff-b095-4091-88f1-75973814a373`
对应 `.dsh/design/task-7432eeff-b095-4091-88f1-75973814a373.md`（本文件为完整草稿）。

## 0. 需求与澄清

原始需求（objective 唯一编号项，req/1）：点「历史」→ 点某条提交 → 右侧展示提交的文件变更列表；该列表的右边栏不能向右拉宽，只有左边栏可以向左拉动，且那条线只是在拉宽/拉窄「历史提交记录」列，不是拉宽文件变更列表；优化为允许文件变更列表的右边栏可以向右拉宽或拉窄。

用户选择题澄清（两项均确认）：

- **两栏状态下就能拖右边界**：点提交后只有「提交历史 | 文件变更列表」两栏时，详情栏右边缘即出现可拖分隔线；向右拖变宽、向左拖变窄；点文件出第三栏后同一条线继续可用。
- **需要记住**：沿用 `LAYOUT_KEY` 的 `historyRatios` 与函数式 `setLayout` 写回，刷新/重开保持，双击复位（`[0.42, 0.42]`）。

歧义消解：用户说的「文件变更列表」= `CommitDetail` 里的 `detail.files` 列表（`src/client.js:16510–16530`），承载它的列是 `detailNode`（`dig-hcol-detail`）；「历史提交记录」= `listNode`（`dig-hcol-list`）。「右边栏」指详情栏**右边缘**的分隔线，不是左侧那条（列表/详情之间）。排除「仅三栏才出现」「不记住宽度」「改列表/详情之间那条线的语义」三种解释。

完成判据：两栏与三栏状态下详情栏右侧都有一条可拖分隔线；拖动改变的是详情栏自身宽度（历史提交记录列保持不变）；比率持久化到 `historyRatios`；既有第一条线（列表/详情）与第三栏 diff 行为不回退。

## 1. 现状与根因（逐符号确证）

| 落点 | 事实 |
|---|---|
| `src/client.js:19048–19052` | 历史三栏渐进：一栏列表、两栏 +详情、三栏 +文件 diff；两条内部分隔线比例记在 `layout.historyRatios` |
| `src/client.js:11306–11320` | `normalizeLayout` 的 `historyRatios`：`[0]` = 列表占整宽，`[1]` = 详情占剩余宽，缺省 `[0.42,0.42]`，clamp 到 `[0.1,0.9]`；旧文档自动兼容 |
| `src/client.js:19088–19112` | `onHistoryRatio(index, px)`：`index===0` 写 `px/total`；否则 `rest = total*(1-ratios[0]) - HISTORY_GUTTER_PX`，写 `px/rest`。函数式 `setLayout` + `normalizeLayout` + `writeLayout` |
| `src/client.js:19113–19128` | `historyGutter(index, nameKey)`：`side:'prev'`、`vertical:true`、`value` 由 `paneBox.width` 换算、`min:80,max:4000`、`onDrag` → `onHistoryRatio` |
| `src/client.js:14124–14217` | `Gutter`：`targetOf` = `previousElementSibling`（`side:'prev'`），`sign=+1`，`pending = drag.size + (at - drag.at)`；`onKeyDown` 用 `extentOf(target) + sign*axis*step` |
| `src/client.js:19129–19133` | `listNode` 宽 `round(ratios[0]*100)%`；`detailNode` 宽 `calc((100% - round(ratios[0]*100)% - 18px) * ratios[1])`，`minWidth:200px`，`flex:'0 0 auto'` |
| `src/client.js:19153–19160` | `historyPane`：两栏时 `[listNode, historyGutter(0), detailNode]`；三栏时再多 `historyGutter(1,'history.columnFiles')` + `fileDiffNode` |
| `src/client.js:20613–20618` | `.dig-history-columns{display:flex;…}`；`.dig-hcol-diff{flex:1}`；`.dig-hcol{min-width:120px}` |
| `src/client.js:11171` | `HISTORY_GUTTER_PX = 9`（CSS 实际 gutter 宽 8px，常量用于 inline 计算） |

**根因（真实渲染与公式推演证据）**：

1. 用 `react-dom@18.3.1/server` 真实渲染 `Gutter`（`src/client.js` 的实现）与 Panel 同构节点：`selectedPath === null`（两栏）时只有 1 个 `role="separator"`，`aria-label="拖动调整提交列表尺寸…"`，顺序 `list → separator → detail`；三栏才有第 2 个 `separator`（`aria-label="拖动调整变更文件尺寸…"`）。即**两栏状态详情栏右侧根本没有线**，用户看到的唯一可拖线是列表/详情之间那条，`side:'prev'` 拖的是 `listNode` —— 逐字吻合「只有左边栏可以向左拉动，只是把历史提交记录拉宽/拉窄」。
2. 三栏时 `historyGutter(1)` 虽存在，但 `side:'prev'` 的 `targetOf` = 详情栏，其 `drag.size` 是详情栏的实测宽；而 `onHistoryRatio(1, px)` 用的是 `rest = total*(1-ratios[0]) - 9`（≈571 for total=1000,r0=0.42），与详情栏真实公式 `(100% - 42% - 18px) * ratios[1]` 的分母 `total - list - 18` 不一致（差 9px），且 `minWidth:200px` 会在比例较小时截住，拖动的 px→比例换算有偏差。
3. 两栏时 `detailNode` 是 `flex:'0 0 auto'` 且宽度只吃掉 `ratios[1]` 部分，剩余约 335px（total=1000）是**空白**，没有任何元素/分隔线占据；三栏时剩余给 `dig-hcol-diff{flex:1}`。

**设计取舍**：不新增第三个比例、不改 `historyRatios` 的 schema（旧文档兼容、AGENTS.md 不变量 7 的布局记忆口径）。把「详情栏右边界」统一成一条**始终存在**的分隔线 `historyGutter(1,'history.columnFiles')`，两栏时它右侧是一个 `flex:1` 的占位/呼吸列（不显示 diff 内容），三栏时右侧是 `fileDiffNode`。这样 `targetOf` 恒为详情栏、`onDrag` 恒为 `onHistoryRatio(1, px)`，比例公式单一且可记住。

**已确证的能力缺口（不安排后续阶段，本方案就地补齐）**：仓库里**没有** `dig-hcol-diff-spacer` 这个类，也没有「两栏状态下详情栏右侧」的任何节点 —— D1 要在 `src/client.js` 的 CSS 数组里新增一条占位类，不能只写 `className` 就假定它有样式。现有 `.dig-hcol-diff{min-width:220px;flex:1}` 若被占位列直接继承，在窄容器下会与 `.dig-hcol{min-width:120px}`、`detailNode` 的 `minWidth:200px` 叠加挤出横向溢出（公式推演：total=600、r=[0.42,0.42] 时 `list252 + 9 + detail200 + 9 + diff220 = 690 > 600`），故占位列必须**覆盖** `min-width:0` 并显式 `flex:1`，不能复用 `dig-hcol-diff` 类。

## 2. 决策

### D1 第二条分隔线在两栏状态也渲染，右侧补一个 flex 占位列

- 选了什么：`src/client.js:19153–19160` 的 `historyPane` 把 `selectedPath === null ? null : historyGutter(1,'history.columnFiles')` 改为**无条件** `historyGutter(1,'history.columnFiles')`；并在其后无条件渲染一个右列：三栏时是现有 `fileDiffNode`（`selectedPath !== null` 时由 `fileDiffNode` 自己返回，`className:'dig-hcol dig-hcol-diff'`），两栏时是 `E('div', { className: 'dig-hcol dig-hcol-spacer' })`。CSS 数组（`src/client.js:20616` 附近）新增 `'.dig-hcol-spacer{flex:1;min-width:0;min-height:0;border-left:1px solid var(--dsw-alias-hairline,var(--dsw-alias-border-l1))}'` —— 与 `.dig-hcol-diff` 同款左边界，但**不**带 `min-width:220px`。
- 为什么：这是让「文件变更列表右边栏」在两栏状态存在的最小改动；`Gutter` 的 `side:'prev'` 于是恒定拿到 `detailNode` 作为 `targetOf`（`previousElementSibling`），`drag.size` 与用户看到的详情栏宽度一致。占位列不渲染 `DiffBody`/空态文案，避免出现「没有可显示的文本差异」这类误导（既有注释明确要求中性占位）；`min-width:0` + `flex:1` 让它只吃掉真正剩余的宽度，窄容器下不挤出溢出（见 §1 的能力缺口推演）。
- 明确表态「三栏后同一条线继续可用」：`selectedPath !== null` 时 `historyGutter(1)` 仍是同一个 `historyGutter(1,'history.columnFiles')` 节点（key 不变 `h-gutter-1`），其 `previousElementSibling` 仍是 `detailNode`，`onDrag` 仍走 `onHistoryRatio(1, px)`；只是右邻从占位列换成 `fileDiffNode`。不新增第三条线、不改 `historyGutter` 的 index 语义。
- 被否决备选：两栏时把 `detailNode` 改成 `flex:1` 吃掉全部剩余宽（那就没有右边界可拖，且 `ratios[1]` 失去意义）；新增第三/第四个 `historyRatios` 分量（schema 变更、`normalizeLayout` 与 smoke 断言全要动）；只在 `detailNode` 上挂 `resize` CSS（绕过既有 `Gutter` 的键盘/双击/指针捕获语义，且无法写回 `LAYOUT_KEY`）；占位列直接复用 `dig-hcol-diff` 类（带入 `min-width:220px` 会溢出，见上）。
- 影响面：仅 `src/client.js` 的 `historyPane` 节点数组与 CSS 数组新增一条占位类；`UgitBody`/`zoneNodes`/`gutterBefore`（`gutterBefore.history` 仍返回 `null`）、`CommitDetail`、`HistoryList`、`DiffBody`、`Gutter` 全部不动。

### D2 让 `onHistoryRatio(1)` 的 px→比例换算与详情栏真实宽度同源

- 选了什么：`src/client.js:19105` 的 `rest` 从 `total * (1 - ratios[0]) - HISTORY_GUTTER_PX` 改为与 `detailNode` 的 inline `calc` 分母**逐字同源**：`total - Math.round(ratios[0]*100)/100*total - HISTORY_GUTTER_PX*2`（`detailNode` 用 `100% - round(r0*100)% - 18px`，`HISTORY_GUTTER_PX*2 === 18`）。`historyGutter(1)` 的 `value`（`src/client.js:19117`）同步改为 `Math.max(80, Math.round((paneBox.width || 0) * (1 - Math.round(ratios[0]*100)/100) - HISTORY_GUTTER_PX*2) * ratios[1])`，使 `aria-valuenow`、双击复位与 `Gutter` 的 `drag.size` 同源；`min:80,max:4000` 与 `clamp` 的 `[0.1,0.9]` 不动。
- 为什么：D1 之后 `historyGutter(1)` 的 `drag.size` 是详情栏真实宽（`extentOf(previousElementSibling)`），`onDrag(px)` 必须把它除回同一个「剩余宽」才能得到正确的 `ratios[1]`；当前分母差 9px 且没有 `listNode` 的百分比取整口径，拖动会偏、且 `value` 与真实宽不一致会让 aria 值与视觉矛盾。注意 `paneBox`（`16975`）是面板 body 宽，而 `onHistoryRatio` 用 `historyZoneRef.getBoundingClientRect().width`；两者在 history zone 独占 `dig-pane-main` 时近似相等，这个近似是**既有实现**，本轮不引入新的测量源、不改 `useMeasureLayoutEffect`。`detailNode` 的 `minWidth:200px` 与 `normalizeLayout` 的 clamp 是既有边界，D4 列为遗留风险，不改语义。
- 被否决备选：让 `Gutter` 直接回报比例（要改公共 `Gutter` 组件契约，影响面板级所有分隔线，超出范围）；把 `side` 改成 `'next'`（会变成拖右邻列，与 `history.columnFiles` 语义相反，且 `sign` 取反破坏既有两条线）；把 `minWidth:200px` 或 `clamp` 一起改掉（会把边界问题混进本次提示/拖拽优化，超出范围）。
- 影响面：`onHistoryRatio` 与 `historyGutter` 两个局部函数；`normalizeLayout` 的 clamp/默认值、`LAYOUT_KEY` key/version、`writeLayout`、`Gutter`、`PANE_LIMITS`/`paneGeometry` 全部不动。

### D3 保持既有线 0 与三栏 diff 语义，补回归断言与 CHANGELOG

- 选了什么：`historyGutter(0,'history.columnList')` 与 `onHistoryRatio(0)` 一字不动；三栏 `fileDiffNode` 的渲染、`selectedPath`/`openDiff`/`resetDiff` 链一字不动。`tests/smoke.mjs` 新增用例钉住：`historyPane` 无条件渲染 `historyGutter(1,'history.columnFiles')`、两栏 `dig-hcol-spacer` 占位列与其 CSS `min-width:0`、新 `rest` 公式、`onHistoryRatio` 仍函数式 `setLayout` + `normalizeLayout` + `writeLayout`、`HISTORY_GUTTER_PX = 9` 与 21 门词典键集不变；`CHANGELOG.md` 的 `## Unreleased` 追加一条 fix。
- 为什么：AGENTS.md 变更记录纪律与不变量 7（布局记忆）/不变量 10（词典）/不变量 12（hooks 依赖）；本轮改到「有数据才出现」的 chrome（历史详情栏），按不变量 7 应跑 `scripts/layout-probe.mjs`，但它需要干净隔离实例与用户配合，本轮用真实 `react-dom/server` 渲染 + 公式推演代替并写明缺口（D4）。
- 验证命令：`node --check src/client.js`、`node --test tests/smoke.mjs`、`npm test`、`scripts/ssr-check.mjs`、`git diff --check`；另写一个直驱 `normalizeLayout` 与宽度公式的临时探针，贴出两栏/三栏真实数值。
- 被否决备选：改动 `scripts/layout-probe.mjs` 让它覆盖历史栏（需启动隔离实例，AGENTS.md 明确「绝不替用户重启他的实例」，且本轮不新增探针脚本）。
- 影响面：`tests/smoke.mjs`、`CHANGELOG.md`；版本号、README 中英文、效果图、profile、实例 `node_modules`/tarball 不动。

### D4 边界、安全、回退与遗留风险

- 来源：AGENTS.md 不变量 3/4/5/7/10/12/15/16、变更记录纪律、环境纪律。
- 明确不做：宿主半/`WRITE_METHODS`/信任围栏/`confirm: true`；21 门词典（零新文案键）；`UgitBody`/`UGIT_TABS`/`LAYOUT_KEY` schema 与 version；`Gutter` 公共组件契约；`CommitDetail`/`HistoryList`/`DiffBody`；版本号/README/效果图/profile；不替用户重启 `dsh web`、不动实例。
- 易被误认为范围内但排除：把「历史提交记录」列也做成可拖右边界（它已有 gutter 0）；调整三栏 diff 列的最小宽（`.dig-hcol-diff{min-width:220px}` 不动）；新增设置项让用户开关这条线（用户只要能拖，不要新配置）；顺手修 `minWidth:200px` 与 clamp 的边界冲突（既有行为，本轮只让线出现并拖得动，不改下限语义）。
- 安全不变式：全部不变；本轮纯客户端渲染层，无新路由/凭据/文件访问/写方法。
- 最坏后果：占位列或比例算错导致详情栏宽度不随拖动变化、或三栏 diff 被挤窄；不会误提交/丢数据/推送。影响仅限历史 Tab 的详情视图（三座位共用 `Panel`，行为一致）。
- 回退：无数据迁移（`historyRatios` 仍是两个 `[0.1,0.9]` 内的数，旧文档可读）、无已发布接口语义变更、无新增持久化键；`git revert` 或还原三处文件即可。唯一外部可见变化正是需求要求的「详情栏右边界可拖」。
- 遗留风险（本次不解决）：① `minWidth:200px` 与 `.dig-hcol-diff{min-width:220px}` 在极窄容器或 `ratios[1]` 接近 0.9 时仍可能挤出溢出（公式推演：total=1000、r=[0.42,0.9] 时 `420+9+506+9+220=1164>1000`），这是三栏 `fileDiffNode` 的既有 CSS 边界，本轮占位列已避开但三栏仍存在；建议用 `node scripts/layout-probe.mjs <隔离实例 URL>` 真机量测并单独处理。② `scripts/layout-probe.mjs` 未跑（需要干净隔离实例，按 AGENTS.md 由用户掌握重启），本轮用真实 `react-dom/server` 渲染 + 公式推演代替；③ `paneBox` 与 `historyZoneRef` 两个测量源近似相等而非严格相等（既有实现），`aria-valuenow` 在嵌套分区时可能有几 px 漂移，建议真机量测；④ 20 门译文未母语校对（本轮零新文案键，无影响）。

## 3. 双向追溯

| 需求/约束 | 决策落点 |
|---|---|
| req/1「右边栏可向右拉宽或拉窄」+ 澄清「两栏状态下就能拖」 | D1（无条件渲染 gutter 1 + 占位列）、D2（px→比例同源） |
| 澄清「需要记住」 | D1/D2 复用 `historyRatios` + 函数式 `setLayout`/`writeLayout`，D3 断言钉住 |
| 不变量 7（布局记忆/`LAYOUT_KEY`） | D2、D3、D4 |
| 不变量 10（21 门词典） | D3（零新键，键集断言） |
| 不变量 12（hooks 依赖求值） | D1/D2 只改普通渲染期函数，无新 hook |
| 不变量 3/4/5/15/16、信任围栏 | D4 逐条确认不变 |
| 变更记录纪律 | D3 |

无无来源决策；D1 与 D2 是同一条线的「存在」与「算法」，不矛盾。
