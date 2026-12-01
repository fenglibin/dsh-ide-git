# 「待提交」去重：加入后从变更列表消失、移出后回归

## 背景

「变更」tab 走 ugit 扁平列表（`ChangesPanel` 的 `props.ugitFlat === true` 分支），把
`conflicted / staged / unstaged / untracked / ignored` 五组文件合并成一个平铺列表渲染；
「待提交」区（`pendingPaths`，本地 `PENDING_KEY` 标记集合）则独立沉在列表最底部。

现状缺陷：`togglePending(path, true)` 只往 `pendingPaths` 加路径，**没有在上方平铺列表
渲染时过滤**，于是同一个文件会在「变更」列表和底部「待提交」区各出现一次。用户期望：
加入待提交后文件从上方列表消失，移出后回到列表。

## 需求落点对照

| 对齐后的需求 | 落点 |
| --- | --- |
| 加入待提交 → 文件从平铺列表消失、出现在待提交区 | D1（列表过滤）+ D4（待提交区渲染不变，属既有行为） |
| 「变更 N」计数同步递减 | D2 |
| 移出（单行/批量/全部/提交后清空）→ 文件回到列表 | D4 |
| 全部文件进待提交时列表正确显示空态、待提交区仍可见 | D2（空态条件收紧，见下） |
| 多选/Ctrl+A/Shift/选中清理与待提交区一致，已进待提交的文件不再被选中 | D3 |

## 决策

### D1 过滤点：只改 ugit 扁平分支，不动分组分支

**选什么**：在 `ChangesPanel` 的 `changeItems` `useMemo`（`src/client.js` 约 15208 行起）
里，`props.ugitFlat === true` 分支构造平铺 `flat` 的循环（约 15291 行
`for (const [key, entries] of [['conflicted',…],…])`）中，跳过 `pendingPaths.has(item.path)`
的条目。**五组（conflicted / staged / unstaged / untracked / ignored）一律跳过**——任何组的
文件进了待提交，都从平铺列表隐藏，与「变更列表」= 整个平铺列表的用户心智一致。

**为什么**：
- 过滤点必须在**渲染层**（`changeItems` 是列表的唯一数据源，窗口化、框选、Shift 范围都从
  它派生），一处改动即同时覆盖所有组与所有派生逻辑。
- 待提交区本身的渲染代码（约 15307–15343 行）**不改**：文件进待提交后出现在待提交区是既有
  行为，不是本次要改的。

**被否决的备选**：
- 在宿主 `summary` / `classify`（`src/host/git.js`）里过滤 → 否决：`pendingPaths` 是纯客户端
  localStorage 标记，宿主半不知道它；且污染只读 `summary` 会破坏非 ugit 分组视图、提交详情
  文件列表等其它消费方。
- 把「待提交」改造成 git 原生暂存（stage）→ 用户已明确否决（对齐时选「只改待提交标记，不动
  stage/unstage」）。

**影响面**：`src/client.js` 的 `ChangesPanel.changeItems`；平铺列表的显示内容；窗口化
`changeOffsets`、框选 `rectsOf`、Shift 范围 `orderedRowKeys` 随渲染项自动收窄。宿主半零改动。

### D2 计数与空态：`total` 只统计仍留在列表的文件，空态避开待提交区

**选什么**：
- 新增 `visibleChangeCount`：非 ugit 下 = 原 `total`；ugit 下 = 四组
  （conflicted + staged + unstaged + untracked，**不含 ignored**，与现状 `total` 口径一致）
  中 `!pendingPaths.has(entry.path)` 的个数。
- `total`（约 15089 行）统一改用 `visibleChangeCount`，驱动头部「变更 N」徽标与空态。
- **空态条件收紧**：现在的 `total === 0 && ignored.length === 0`（约 15511 行）在全部文件进
  待提交后会误判为空。改为「`visibleChangeCount === 0 && ignored.length === 0` 且
  （非 ugit 或 `pendingPaths.size === 0`）」，即**只有平铺列表和待提交区都为空才显示
  「没有未提交的变更」空态**；否则底部「待提交 N」区仍可见，不弹空态。

**为什么**：
- `total` 被头部徽标（约 15464 行）和空态（约 15511 行）两处引用，改一个统一值即可，避免逐处
  判断漏改。
- 空态与待提交区必须在渲染上互斥：两者同属 `dig-changes-list` 的可视区，同时出现会显示
  「没有变更」却又列出待提交文件，自相矛盾。

**影响面**：`ChangesPanel` 内的 `total` 计算与空态判断；「变更 N」徽标数值；头部空态文案出现
时机。`ignored` 计数语义不变（仍不计入 `total`，仍单独参与空态条件）。

### D3 选中态与多选一致性

文件进待提交后，其变更行 key（`group:path`，如 `unstaged:a.txt`）从列表消失，待提交行 key 是
`pending:a.txt`，两者不同。三处需同步：

1. **refresh/待提交变化后的选中清理**（`useEffect`，约 18039 行，依赖 `[summary, pendingPaths]`）：
   构造 `alive` 集合时，对四组（conflicted/staged/unstaged/untracked）的每个 `entry` **只在
   `!pendingPaths.has(entry.path)` 时才 `alive.add(group + ':' + entry.path)`**；`pending:path`
   键仍按现状单独 `alive.add('pending:' + path)`。这样「添加至待提交」后该文件的 `group:path`
   选中键被立即清掉（effect 随 `pendingPaths` 变化触发），而待提交行选中保留。
2. **Ctrl+A**（`onChangesKeyDown`，约 18090 行）：遍历四组 `add` 时跳过
   `pendingPaths.has(entry.path)` 的条目，只选仍显示的文件。ignored 本就不在 Ctrl+A 范围内，
   无需处理。
3. **Shift 范围 / 框选**：二者基于 `changeItems` 渲染项（`orderedRowKeys` / `rectsOf`），D1
   过滤后自然不含已隐藏文件，**无需额外改动**（仅确认，不改代码）。

**为什么**：不改会残留「幽灵选中」——`group:path` 键指向已不在列表里的行，导致右键多选
（`changeSelectionGroups`）、Delete、批量操作对不可见文件生效。

**影响面**：`ChangesPanel` 外的 `Panel` 层两处（选中清理 effect、Ctrl+A handler）；不新增状态、
不新增 props。

### D4 移出 / 提交后清空 / 忽略跳过：无需额外改动

- **移出**（单行 `togglePending(path,false)` / 批量 `removePendingMany` / 全部
  `removePendingAll`，约 17310–17332 行）：从 `pendingPaths` 删除 → D1 过滤解除 → 文件自动回到
  平铺列表。
- **提交成功**（`run('commit')` 后非 skipped，约 17290–17293 行）：已把 `pendingPaths` 清空 →
  过滤解除 → 文件回到列表。
- **被 `.gitignore` 忽略的路径 `skipped:true`**：`pendingPaths` 不清空（既有逻辑），文件仍留在
  待提交区、不回列表，符合既有「忽略路径跳过」语义。

**为什么**：过滤随 `pendingPaths` 集合变化自动生效/解除，上述路径只改集合、不改列表渲染，
因此本次对它们零改动，无需新增决策。

**影响面**：无新增代码；依赖既有 `togglePending` / `removePendingMany` / `removePendingAll` /
`run` 的行为保持不动。

## 不改的范围（边界）

- **宿主半任何文件**（`src/host/*.js`）、任何 git 调用、`stage` / `unstage`：待提交是纯客户端
  标记，与 git 索引无关；用户明确要求不动 stage/unstage。
- **`PENDING_KEY`（`dsh-ide-git.pending.v1`）持久化 schema**：只读集合做显示过滤，不改存储格式。
- **词典（21 门）**：不新增、不改动任何文案键；计数与空态复用现有文案。
- **非 ugit（compact/stack 窄栏退化）分组视图**：窄栏没有待提交区，过滤会让文件凭空消失且
  无处找回；该分支的 `emitGroup` 渲染保持原样。
- **「待提交 N」徽标**：仍由 `pendingPaths.size` 单独统计，不变。
- **ignored 显示开关 `showIgnored`**：不变；ignored 文件单行右键加进待提交后同样按 D1 隐藏
  （提交时由宿主按既有「忽略路径跳过」语义处理）。

## 风险与回退

- **最坏后果**：仅客户端渲染层——列表显示错乱（文件消失/重复/空态误显）或计数不符，**不触碰
  git 数据、不触碰持久化格式、不触碰宿主 API**。刷新页面或重开面板即可恢复正确显示。
- **回退路径**：纯渲染层改动，无数据格式迁移、无已发布接口语义变更，`git revert` 单提交即可
  完整回退；`PENDING_KEY` 里的既有标记数据不受影响，回退后行为回到现状（文件两处各出现一次）。
- **安全/权限边界**：不触及认证、授权、沙箱、文件访问、凭据——本次只改客户端内存里的列表
  派生逻辑与选中态，不新增任何请求、路由或持久化写入路径。
- **遗留风险**：真机 `scripts/layout-probe.mjs` 需要隔离实例（发布版 CLI + 干净 `DSH_HOME`），
  若本轮环境不具备则如实标注「未跑真机探针」，靠 `ssr-check` + smoke 断言兜底渲染层正确性。

## 验证

1. `node --check src/client.js`。
2. `tests/smoke.mjs`：为 D1（ugit flat 循环跳过 pending 路径）、D2（`visibleChangeCount` 只算
   四组且空态条件含 pending 为空）、D3（refresh 清理跳过 pending 的 group 键、Ctrl+A 跳过
   pending）各补断言；确认无新增词典键。
3. `scripts/ssr-check.mjs` 四座位自检（改到「有数据才出现」的列表 chrome 必须跑）。
4. 真机 `scripts/layout-probe.mjs`（若环境具备）验证列表显示去重、计数递减、全部进待提交时空态
   与待提交区并存正确；否则如实标注。
