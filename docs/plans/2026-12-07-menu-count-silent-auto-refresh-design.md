# 2026-12-07 ⋯ 菜单计数修正 + 「变更」Tab 无感自动刷新设计

> 本文是 `record_design` 摘要指向的完整方案草稿。已按「原始需求 ↔ 决策」双向追溯复核并就地改写：
> 补上决策的理由、备选与否决、影响面、具体落点、与仓库现状的冲突解决、逐条表态与边界风险。

## 0. 需求、对齐结论与采用的解释

### 0.1 原始需求逐条（来自 task objective）

- **req/1**：「变更」列表顶部右侧 ⋯ 菜单里的 `添加 XX 个文件至“待提交”`，数量统计不对，
  **没有排除已经添加到「待提交」中的文件的数量**。
- **req/2**：「变更」列表或已加入「待提交」变更列表中的文件，**不会在其它 git 管理工具对当前
  git 的文件做了提交后自动消失**；同时要求**在其它地方对当前工程的内容有变更时也自动加进来
  展示**；原来有一个自动刷新实现，但它「每次都导致状态和变更数量在重算时会导致状态变化明显
  有损用户」而被去掉；本轮要优化成「**『变更』打开后的自动刷新的实现不要影响到用户的体验**」。

### 0.2 分析阶段与用户澄清定下的结论

- 分析记录（`.dsh/analysis/task-5b8c4802-1a83-41ad-924d-3b76591e267d.md`）：验收判据为
  「菜单 N 与实际 run() 添加的路径集合严格一致且不含 pendingPaths 内路径；外部提交/外部改动后
  变更列表与待提交区在轮询周期内自动更新；轮询不产生 busy 徽标、错误横幅、加载 trace、统计徽标
  闪烁、列表重绘（指纹不变时零 state 写入）；不重拉分支树/历史」。
- 用户选择题确认（两项）：
  - **自动刷新范围 = 仅当前「变更」Tab**（`layout.activeTab === 'changes'`）且面板可见时；
    切到历史/工作区 Tab 立刻暂停。
  - **外部提交后待提交区里已不存在的路径 = 自动清理**（从 `PENDING_KEY` 移除），待提交行自然
    消失，避免提交时报路径不存在。

### 0.3 需求歧义、矛盾与采用的解释（不静默按自己的理解实现）

| 歧义点 | 采用的解释 | 被排除的解释与理由 |
|---|---|---|
| 「变更打开后的自动刷新」中「打开」指什么 | 指 `layout.activeTab === 'changes'` 且 `props.visible === true`（用户澄清已确认），**不是**「面板挂载过」或「文件系统 watcher」 | 排除「面板挂载即常驻轮询」：用户明确选了仅变更 Tab；排除 fs watcher：见 D5 |
| 「自动加进来展示」的时效 | 轮询周期（12s）内的最终一致，**不是**实时/事件推送 | 排除 WebSocket / fs 事件：宿主半无此能力（见 §1.2 确证表），且用户要的是「自动刷新」而非「实时监控」 |
| 「不要影响到用户的体验」的判据 | 指纹不变时**零 React state 写入**；不走 `guard`/`trace`/`fetchRemote`；不重拉分支树与历史；不闪统计徽标；不弹错误横幅 | 排除「缩短间隔让它更快」：那只会放大旧实现的重绘问题；排除「加一个刷新中提示」：那本身就是在打扰用户 |
| req/2 与 `scripts/selection-probe.mjs` 9e「外部提交自动进历史」是否冲突 | **以用户澄清为准**：本轮不重拉历史与分支树，该探针的 9e 断言不在本轮范围内，作为已知遗留风险显式列出（§7.6） | 排除「顺便把 9e 修回来」：那等于把自动刷新扩到全面板，直接违背用户澄清；也不在本轮安排后续阶段工作 |
| 计数口径里的 `conflicted` 与重复路径 | 与 `visibleChangeCountOf` 的四组口径一致（含 `conflicted`、去重），见 D1 的取舍理由 | 排除「只从 `allChangePaths` 里减掉 pending 数量」：同路径可能在 staged/unstaged 两组重复出现，减数量仍会与实际 `run()` 添加数不符 |

### 0.4 反向追溯总表

| 需求 / 约束 | 对应决策 | 具体落点（文件:符号） |
|---|---|---|
| req/1 | D1 | `src/client.js` 的 `pending dedup core` → `pendingAddPathsOf`；`Panel.moreMenu` 的 `pend-all` |
| req/2 外部提交后自动消失 | D2 + D3 | `loadSummary` quiet 模式 + 轮询 effect + `pendingStaleOf` + `removePendingMany` |
| req/2 外部改动自动出现 | D2 | 同上（指纹含五组路径与 ±，变化即原子替换） |
| req/2 不影响体验 | D2 + D4 | `summaryFingerprintOf` 门控、不走 `guard`/`trace`、仅变更 Tab、`inFlight` |
| 澄清①仅变更 Tab | D4 | 轮询 effect 的条件与依赖数组 |
| 澄清②自动清理陈旧标记 | D3 | `pendingStaleOf` + `removePendingMany` + `pendingPathsRef` |
| AGENTS.md 不变量 12（hooks 依赖 TDZ） | D2/D4 落点约束 | 轮询 effect 声明在 `loadSummary`/`removePendingMany`/`pendingPathsRef` 之后 |
| AGENTS.md 不变量 10（词典键集） | §6 表态 | 零新文案键 |
| `tests/smoke.mjs:2966-2967` 既有断言 | §4.1 | 诚实改写为等价断言 |

## 1. 根因与仓库现状确证

### 1.1 菜单计数（req/1）

`Panel.moreMenu`（`src/client.js:19072` 起）里：

```js
const stageable = summary === null ? [] : summary.changes.unstaged.concat(summary.changes.untracked)
const stagedPaths = summary === null ? [] : summary.changes.staged.map((entry) => entry.path)
const allChangePaths = stagedPaths.concat(stageable.map((entry) => entry.path))
...
allChangePaths.length > 0 ? { id: 'pend-all', icon: 'inbox', tone: 'accent',
  label: fill(t('menu.pendAddN'), { n: allChangePaths.length }),
  run: () => { for (const path of allChangePaths) togglePending(path, true) } } : null,
```

`allChangePaths` 完全不读 `pendingPaths`；而 `ChangesPanel`（`src/client.js:15169`）的扁平列表已用
`pendingIsMarked`/`visibleFlatRowsOf` 把 pending 路径隐藏、头部「变更 N」改成
`visibleChangeCountOf([conflicted, staged, unstaged, untracked], props.pendingPaths)`。
两边口径不一致 → 菜单 N 比用户实际看到、实际会被添加的文件多。另有历史遗留偏移：
`allChangePaths` 不含 `conflicted`，且同路径可同时出现在 `staged` 与 `unstaged` 两组（git 允许
已暂存文件再被改一次），旧数组会重复计入 N，而 `Set.add` 幂等使实际添加数偏小。

### 1.2 自动刷新被移除的原因（req/2）

`45fcd53` 的 diff 已实证：旧实现是 `setInterval(..., AUTO_REFRESH_MS = 12000)`，每次 tick 都
`loadSummary()` → `setSummary(merged)`。当时 `loadSummary` 在 `statsDeferred` 骨架帧会先
`setSummary(data)`（统计为空）再合并 → 每次轮询先闪一片「权限」徽标，再变回真实数字；且
无条件 `setSummary` 让整个列表重绘，即用户描述的「状态和变更数量在重算时状态变化明显」。
该提交同时做了两件事：①`loadSummary` 改为**原子替换**（`lastStatsRef.current !== null` 时
骨架帧不 `setSummary`，等 stats 回来一次性 `setSummary(merged)`）；②把 12s 轮询整体删掉。

**结论：原子替换的修复已经落地，但轮询没有以新语义恢复**。这是本轮要补的缺口。

### 1.3 设计提到的符号逐个确证（不凭记忆）

> 下表行号为**改前基线**（本轮实现之前）。复审 round 2 已按实现后代码逐行复确证，
> 新坐标见 §3 的「改前基线 → 实现后」列；符号与所属模块均未变化。

| 符号 / 字段 / 路径 | 真实位置 | 结论 |
|---|---|---|
| `function Panel(props)` | `src/client.js:16520` | 存在，轮询 effect 挂在它内部 |
| `const [layout, setLayout] = useState(readLayout)` | `src/client.js:16606` | 存在，`layout.activeTab` 可读 |
| `const UGIT_TAB_IDS = ['changes','history']` | `src/client.js:11192` | 存在，`'changes'` 是合法值；`UGIT_TABS.workspace` 仅为旧文档迁移保留 |
| `props.visible` | `src/client.js:20872` 传入 → `:16693` `revealVisibleRef` → `:17507` 同步 | 存在，是被 better-sidebar / 原生座位传入的既有 prop |
| `const [pendingPaths, setPendingPaths] = useState(() => new Set())` | `src/client.js:16586` | 存在 |
| `const pendingRepoRef = useRef('')` | `src/client.js:16587` | 存在 |
| `const lastStatsRef = useRef(null)` | `src/client.js:16299` 附近（commit `45fcd53` 引入） | 存在，存「上一份完整 summary」 |
| `const applyStats = (data, statsPayload) => ...` | `src/client.js:17106` | 存在；**未变形为返回 `data`（仍带 `statsDeferred: true`）** —— 指纹必须排除该字段 |
| `const loadSummary = useCallback(async (onPhase) => ..., [base, showIgnored])` | `src/client.js:17143-17185` | 存在；唯一调用点 `src/client.js:17260` 的 `refresh()` 里 `loadSummary(phase)` |
| `const guard = useCallback(async (work) => ...` | `src/client.js:16958` | 存在，设置 `setBusy(true)` 与 `setError(null)` |
| `const refresh = useCallback(async (opts) => ...` | `src/client.js:17236` | 存在，依赖数组含 `loadSummary`、会调 `writePaintPage` |
| `const removePendingMany = useCallback((paths) => ...` | `src/client.js:17393` | 存在，一次 set + 一次 `writePendingMap` |
| `const togglePending` / `removePendingAll` | `src/client.js:17382` / `:17401` | 存在 |
| `PENDING_KEY` / `readPendingMap` / `writePendingMap` | `src/client.js:11147-11157` | 存在，schema 是 `{ [repoRoot]: string[] }` |
| `pending dedup core` 可切片块 | `src/client.js:11462-11538` | 存在，`tests/smoke.mjs` 用 `client.slice(...)` + `new Function` 直驱 |
| `visibleFlatRowsOf` / `visibleChangeCountOf` / `pendingRowsOf` / `diffSeedOf` / `pendingIsMarked` | 同上块内 | 存在；新纯函数加入同一块 |
| `summary` 的 `head` / `branch` / `detached` / `upstream` / `ahead` / `behind` / `origin` / `stashCount` / `worktrees` / `operation` / `repoRoot` / `cwd` / `changes` / `statsDeferred` | `src/host/read.js:63-87` | 全部存在；`head` 由 `git rev-parse HEAD` 得到（`read.js:55`） |
| `changes` 五组条目字段 | `src/host/read.js` 的 `decorate()`、`src/host/git.js` 的 `parsePorcelain` | `path` / `index` / `worktree` / `additions` / `deletions` / `binary` 均存在 |
| `request()` / `isTrusted` / `WRITE_METHODS` | `src/client.js:10083` 附近 / `src/host/http.js` | 存在；`summary` 与 `stats` 是只读方法，不进 `WRITE_METHODS` |
| `AUTO_REFRESH_MS` | **当前 `src/client.js` 已无**（`45fcd53` 删除）；`tests/smoke.mjs:2966` 断言它不存在 | 不可直接复用该名，见 §4.1 |
| `changeGroupsOf` / `pendingPathsRef` | **当前不存在** | 设计不能假设它们存在；`pendingPathsRef` 是本轮新增，`changeGroupsOf` 不使用，改用字面量 groups（见 D2/D3 落点） |
| `scripts/selection-probe.mjs` 9e | `scripts/selection-probe.mjs:511-535` | 存在，断言「外部终端提交 ≤22s 自动进历史」 |

### 1.4 两个 groups 形状不要混用（可行性细节）

既有纯函数的参数形状**不一致**，实现时必须按各自签名传：

- `visibleFlatRowsOf(groups, pendingPaths)`、`pendingRowsOf(groups, pendingPaths)`：
  `groups` 是 `[[key, entries], ...]`。
- `visibleChangeCountOf(groups, pendingPaths)`：`groups` 是 `[entries, ...]`（只有条目数组）。

本轮新增的 `pendingAddPathsOf(groups, pendingPaths)` 与 `pendingStaleOf(groups, pendingPaths)`
统一采用 `[[key, entries], ...]`，与 `visibleFlatRowsOf`/`pendingRowsOf` 同形，
并在 `tests/smoke.mjs` 里用真实返回值钉住形状。

## 2. 决策

### D1 ⋯ 菜单的 N 与实际动作同源，并统一到四组去重口径

**选了什么**：在 `pending dedup core` 块新增纯函数
`pendingAddPathsOf(groups, pendingPaths)`（`groups` 为 `[[key, entries], ...]`）：按
`conflicted → staged → unstaged → untracked` 顺序，输出**未被 `pendingIsMarked` 标记**且**按路径
去重**的字符串数组。`Panel.moreMenu` 的 `pend-all` 项改为：

```js
const pendAddGroups = summary === null ? [] : [
  ['conflicted', summary.changes.conflicted], ['staged', summary.changes.staged],
  ['unstaged', summary.changes.unstaged], ['untracked', summary.changes.untracked],
]
const pendAddPaths = pendingAddPathsOf(pendAddGroups, pendingPaths)
...
pendAddPaths.length > 0 ? { id: 'pend-all', icon: 'inbox', tone: 'accent',
  label: fill(t('menu.pendAddN'), { n: pendAddPaths.length }),
  run: () => { for (const path of pendAddPaths) togglePending(path, true) } } : null,
```

即**显示的数字与点击后真正加入待提交区的路径数组严格同源**。

**为什么这么选**：req/1 的字面缺口是「没排除已加入待提交的文件」，最小修法是过滤 pending；但如果
只做过滤，`allChangePaths` 自身的两处旧偏差仍然存在（不含 `conflicted`、重复路径），N 与
`run()` 的实际效果仍可能不符，且头部「变更 N」用的是四组去重口径，菜单与头部会继续打架。
把三者统一到同一个纯函数是最小的、可直驱验证的修法。

**被否决的备选**：
1. 在 `allChangePaths` 后面加 `.filter((p) => !pendingPaths.has(p))` —— 否决：重复路径与
   `conflicted` 偏差仍在，且 `moreMenu` 内部再写一份过滤逻辑会形成第二套口径。
2. 直接用 `visibleChangeCountOf([...], pendingPaths)` 当 N —— 否决：它返回数量而不是路径数组，
   `run()` 仍需另算一份集合，两者可能再次漂移；且它的 groups 形状不同（§1.4）。
3. 改 `ChangesPanel` 头部「变更 N」去迁就菜单 —— 否决：头部口径已在 `2223e2c` 与用户确认，
   改动面更大且与 req/1 无关。

**影响面**：仅 `src/client.js` 的 `pending dedup core` 与 `Panel.moreMenu` 的 `pend-all` 一项；
`c-all` / `c-all-amend` / `c-all-sign` 的 `disabled` 仍用 `allChangePaths`（「提交全部」=
提交 index 里全部暂存内容 + `git add -A` 可纳入的改动，与「待提交区」是两回事），不改语义；
头部「变更 N」、扁平列表、待提交区、Ctrl+A、选中清理均不改。

### D2 指纹驱动、原子替换、指纹不变零写入的无感轮询

**选了什么**：在 `pending dedup core` 新增纯函数 `summaryFingerprintOf(summary)`，把一份完整
summary 压成稳定字符串；给 `loadSummary` 加 quiet 模式；新增仅部分条件下生效的轮询 effect。

1. `summaryFingerprintOf(summary)`：坏输入（`null` / 非对象 / `changes` 非对象）返回 `''`；
   正常返回按固定顺序拼的字符串，字段为
   `repoRoot|cwd|head|branch|detached|upstream|ahead|behind|origin|operation|stashCount`
   加上五组（`conflicted/staged/unstaged/untracked/ignored`）条目按 `group|path` 字典序排好后的
   `[path, index, worktree, additions, deletions, binary]`。
   **明确排除** `statsDeferred`（`applyStats` 未变形为会返回仍带 `statsDeferred: true` 的 `data`，
   而其它路径可能是 `false`；它是加载机制标记不是仓库状态，纳入会造成假变化）、
   `ignoredTruncated`（只是截断标记）、`worktrees`（数组结构复杂且不影响变更列表）。
2. `loadSummary(onPhase, opts)`（`opts.quiet === true` 时生效）：
   - `quiet` 时 `phase` 一律为 `null`（不触发 `trace`）；`refresh()` 继续以 `loadSummary(phase)`
     调用，行为一字不变。
   - 骨架帧沿用既有分支：`lastStatsRef.current === null && data.statsDeferred === true` 才
     `setSummary(data)`。
   - 得到最终 `merged`（或 `data`）后，计算 `before = summaryFingerprintOf(lastStatsRef.current)`
     与 `after = summaryFingerprintOf(merged)`；
     **若 `quiet === true && before !== '' && after === before`**：不 `setSummary`、不写
     `lastStatsRef`，返回 `null`（无变化）。`before === ''`（首屏竞态 / 坏数据）时**不跳过**，
     按正常原子替换落地 —— 否则首屏第一次外部变化会被永久丢弃。
   - 其余路径照旧 `lastStatsRef.current = merged; setSummary(merged)` 并返回 `merged`。
   - `catch` 分支保持不变（`phase` 为 `null` 时不会抛）；quiet 调用的失败由轮询 `catch` 静默吞掉，
     **不调用 `guard`**，因此不设 `setBusy(true)`、不清空也不写入 `error`/`errorCode` 横幅。
3. 轮询 effect（挂在 `Panel` 内，声明在 `loadSummary` / `removePendingAll` **之后**、
   `mergeWithMode` 之前，遵守 AGENTS.md 不变量 12 的 hooks 依赖 TDZ 规则）。
   **实现复核补记**：初版把它放在 `:17343` 的旧「12s 自动刷新已移除」注释处（在
   `removePendingMany`（`:17472`）之前），`scripts/ssr-check.mjs` 真渲染直接报
   `ReferenceError: Cannot access 'removePendingMany' before initialization`；
   已移到 `removePendingMany` 声明之后，并由 smoke 断言钉住两者的先后顺序：

```js
useEffect(() => {
  if (props.visible !== true || layout.activeTab !== 'changes' || repoRoot === null) return undefined
  let inFlight = false
  const timer = setInterval(() => {
    if (inFlight === true) return
    inFlight = true
    void (async () => {
      try {
        const data = await loadSummary(null, { quiet: true })
        if (data === null) return
        const changes = data.changes
        const groups = [['conflicted', ...], ['staged', ...], ['unstaged', ...], ['untracked', ...], ['ignored', ...]]
        const stale = pendingStaleOf(groups, pendingPathsRef.current)
        if (stale.length > 0) removePendingMany(stale)
      } catch (error) { void error } finally { inFlight = false }
    })()
  }, CHANGES_POLL_MS)
  return () => clearInterval(timer)
}, [props.visible, layout.activeTab, repoRoot, loadSummary, removePendingMany])
```

`pendingPathsRef` 是本轮新增的 `useRef(pendingPaths)`，在 `Panel` 渲染期同步赋值
（`pendingPathsRef.current = pendingPaths`），使 effect 依赖数组**不含 `pendingPaths`**（否则每次
标记/清理都会销毁重建定时器）；`removePendingMany` 是 `useCallback`（稳定身份）。

**为什么这么选**：用户明确要求「自动刷新不要影响体验」，而 `45fcd53` 已经把闪烁的根因（骨架帧
提前 `setSummary`）修掉了。所以正确的做法不是把旧轮询原样加回来，而是让轮询**只在仓库状态真的
变化时**才产生一次 React 更新；指纹是判定「真的变化」的唯一门控，且必须包含五组路径与 ±，否则
「外部改动自动出现」「提交后自动消失」都判不出来。把门控放进 `loadSummary` 而不是轮询里，是因为
`setSummary` 发生在 `loadSummary` 内部，轮询拿不到这个写时机。

**被否决的备选**：
1. 恢复 `45fcd53` 之前的 `setInterval` + `loadSummary()` 无条件替换 —— 否决：正是用户报错的实现，
   每 12s 一次列表重绘。
2. 只比对 `head|branch`（旧 `headRef` 的签名法）再决定要不要替换 —— 否决：外部修改工作树文件、
   外部 `git add`、stash、冲突状态变化都不改 HEAD，req/2 的「外部改动自动加进来展示」会失效。
3. 轮询里比 `JSON.stringify` 全量 summary —— 否决：字段顺序、`worktrees` 数组、`statsDeferred`
   等机制字段会造成大量假变化；纯函数可排序、可排除机制字段、可被 smoke 直驱。
4. 用 `request('summary')` 单独做一次「探针」再决定是否调 `loadSummary` —— 否决：多一次 `git
   status` spawn，且探针与新数据之间仍有竞态；quiet 模式把比对放在同一次结果上，无竞态。
5. 把 quiet 判断塞进 `refresh()` 的 `opts` —— 否决：会改变手动刷新 / 写操作后的刷新语义，影响面
   远大于轮询本身。

**影响面**：`src/client.js` 的 `pending dedup core`、`loadSummary`、新增轮询 effect 与
`pendingPathsRef`；`refresh()`、`run()`、`guard()`、`writePaintPage`、首屏缓存、手动刷新按钮全部
不变。宿主半零改动。轮询只发既有的 `summary`（`stats: false`）与 `stats` 两个只读请求，
每 12s 最多一次（有 `inFlight` 去重），不跑 `fetch`。

### D3 自动清理已消失的待提交标记

**选了什么**：`pending dedup core` 新增纯函数 `pendingStaleOf(groups, pendingPaths)`（`groups`
为 `[[key,entries],...]`，含 `ignored` 组）：返回 `pendingPaths` 中在四组 + ignored 里**都找不到
路径**的数组，顺序跟随 `pendingPaths` 的迭代顺序；坏输入返回 `[]`。轮询在指纹变化后调用
`removePendingMany(stale)`，复用既有写回路径（一次 `setPendingPaths` + 一次 `writePendingMap`）。

**为什么这么选**：用户澄清明确要求「自动清理已消失的路径」。待提交路径在 `pendingRowsOf` 里以
最小 `{ path }` 兜底显示；若外部提交把它从 `summary.changes` 里抹掉而不清标记，它会一直以
「幽灵行」占着待提交区，且下次 pathspec 提交会因路径不存在而失败。清理只在指纹变化后触发是充分
的：pending 路径从五组消失本身就是五组内容变化，必然改指纹，所以不存在「指纹没变但标记已陈旧」
的窗口。`ignored` 组纳入是为了不误清「被忽略但用户仍显式标记」的路径（`v0.37.9` 的
`ignoredPaths` 场景会保留标记）。

**被否决的备选**：
1. 每次轮询都无条件清理 —— 否决：即使指纹没变也要读 `pendingPaths` 并可能写 `PENDING_KEY`，
   违背「指纹不变零写入」。
2. 在 `run('commit')` 成功分支里顺带全量清理 —— 否决：只覆盖面板内提交，覆盖不了用户强调的
   「其它 git 管理工具」。
3. 保留标记、只在 UI 上隐藏幽灵行 —— 否决：pathspec 提交仍会带上不存在的路径，且与用户澄清相反。

**影响面**：`src/client.js` 的纯函数与轮询 effect；`PENDING_KEY` 的 **schema 不变**（仍是
`{ [repoRoot]: string[] }`，只是内容少了陈旧项）；`removePendingMany` / `togglePending` /
`removePendingAll` / `run('commit')` 的清空逻辑一字不动。这是本轮唯一会写浏览器本地存储的
行为变化，回退语义见 §7.4。

### D4 仅「变更」Tab 且面板可见时轮询

**选了什么**：轮询 effect 的三个前置条件与依赖数组如 D2 所示；`CHANGES_POLL_MS = 12000`
（新常量名，见 §4.1）。切到 `history` Tab、收起面板、仓库未解析（`repoRoot === null`）时
`clearInterval` 立即生效；`busy === true`（用户正在做写操作）时**不额外跳过** —— 理由：
`inFlight` 已防止轮询自身堆叠，`loadSummary` 只读且宿主 `withRepoLock` 只排队写方法，
而写操作结束后的 `run() → refresh()` 会拿到最新状态；再加一个 `busy` 依赖会让定时器在每次
写操作时销毁重建，反而制造节奏抖动。

**为什么这么选**：直接来自用户澄清①；同时把请求量压到最低（只有用户真的在看「变更」列表时才
有意义）。`layout.activeTab` 是 `normalizeLayout` 归一化过的 `UGIT_TAB_IDS` 值，坏文档会被回落
到 `'changes'`，不会出现「条件永远为 false 所以自动刷新沉默失效」。

**被否决的备选**：
1. 面板可见即轮询（含历史/工作区 Tab）—— 用户明确排除。
2. 用 `document.visibilityState` / 焦点事件进一步节流 —— 否决：`props.visible` 已是面板级可见性，
   再加一层全局可见性既非需求也难以在 smoke 里直驱验证；`props.visible` 在 better-sidebar 通道
   能否可靠为 false 见 §7.6 的假设处置。
3. 把间隔做成设置项 —— 否决：需求未提，且会新增词典键与设置卡面，扩大影响面。

**影响面**：仅新增 effect；`layout` / `normalizeLayout` / `UGIT_TABS` / `UgitTopbar` / 分区模型
全部只读不改。

### D5 不引入 fs watcher，复用既有两阶段 `summary`

**选了什么**：自动刷新的数据来源就是 `loadSummary()` 内部既有的
`request('summary', { ..., ignored: showIgnored, stats: false })` + `request('stats', base)`，
经 `applyStats` 合并成完整 summary。没有新的宿主方法、没有新路由、没有文件系统监听。

**为什么这么选**：需求说的是「自动刷新」，不是「实时监控」；`summary` 的 `git status --porcelain`
+ `numstat` 已经覆盖外部提交（HEAD 变 + 路径从五组消失）、外部修改（路径出现或 ± 变化）、
外部 `git add` / `git reset`（`index`/`worktree` 变）、切分支 / stash / 冲突（head/branch/
operation/stashCount 变）。引入 fs watcher 需要宿主半新增能力（跨平台、忽略规则、节流），
与「不影响体验」和「宿主半零改动」都冲突。

**被否决的备选**：宿主侧 `fs.watch` + 推送 / WebSocket；客户端按文件 mtime 的增量 diff；
把 `stats` 从轮询里省掉（± 变化本身就是用户要看到的「状态变化」，省掉会退回「权限徽标」老路）。

**影响面**：无新宿主能力；`src/host/*` 零改动；`isTrusted` 信任围栏与 `WRITE_METHODS` 不变。

## 3. 具体落点（可据以实现）

> **坐标说明**：下表「改前基线」是设计时（`45fcd53` 之后、本轮实现之前）的行号，供追溯
> §1.3 确证表与 §0.4 反向追溯表；「实现后」是复审 round 2 逐行确证的真实行号
> （`grep -n` 结果，非凭记忆）。两者指同一符号，行号漂移来自本轮新增代码。

| 文件 | 符号 / 位置（改前基线 → 实现后） | 行为变化 |
|---|---|---|
| `src/client.js` | 模块常量区 `:73` → **`:76`** | 新增 `const CHANGES_POLL_MS = 12000`；**不复活** `AUTO_REFRESH_MS` |
| `src/client.js` | `pending dedup core` 块 `:11462-11538` → **`:11462-11610` 附近**；三个新函数 **`:11546` / `:11565` / `:11593`** | 新增纯函数 `pendingAddPathsOf` / `summaryFingerprintOf` / `pendingStaleOf`；既有 5 个纯函数不动 |
| `src/client.js` | `const loadSummary = useCallback` `:17143-17185` → **`:17218`** | 签名改 `(onPhase, opts)`，增 quiet 门控；非 quiet 路径逐字保持，唯一调用点 `refresh()` 仍 `loadSummary(phase)` |
| `src/client.js` | `Panel` 内 `pendingPaths` 声明 `:16586` → **`:16660`** | 新增 `const pendingPathsRef = useRef(pendingPaths)`，渲染期同步赋值 |
| `src/client.js` | `Panel` 内 `removePendingMany`/`removePendingAll` `:17393`/`:17401` → **`:17472`/`:17480`**；轮询 effect **`:17495`**，`mergeWithMode` **`:17520`** | effect 声明在两者之后、`mergeWithMode` 之前；旧 `:17343-17346` 的「12s 自动刷新已移除」注释删除。**顺序是硬约束**：依赖数组引用 `removePendingMany`，声明靠前会 TDZ 报错（SSR 已实证） |
| `src/client.js` | `Panel.moreMenu` `:19074-19101` → **`:19189` 起** | 新增 `pendAddGroups` / `pendAddPaths`，`pend-all` 的 N 与 run 同源 |
| `tests/smoke.mjs` | `:2954-2969` 的 `no stats flicker on refresh; manual refresh only (v0.37.7)` | 按 §4.1 诚实改写 2 条断言并新增 v0.38.4 组（实现后追加在文件末尾） |
| `CHANGELOG.md` | `## Unreleased` 顶部 | 新增一条 fix 记录（含实现期 TDZ 与 smoke 冲突修复、遗留风险） |
| `.dsh/design/...` / `.dsh/changes/...` | 交付记录 | 追加复核修订摘要与变更记录 |
| `openspec/changes/add-changes-tab-silent-poll/` | proposal.md / design.md / tasks.md / specs/<capability>/spec.md | l2 层级债触发后补齐的 OpenSpec 四件套；18 个 Scenario 全覆盖、`openspec validate --strict --json` 通过 |

不改：`src/host/*.js`、`tests/api.test.mjs`、`scripts/*`、`dsh.plugin.json`、`package.json`、
README、`AGENTS.md`、21 门词典键集、既有 openspec 归档、实例里的 `node_modules`/tarball。

## 4. 与仓库现状的冲突解决

### 4.1 `tests/smoke.mjs:2966-2967` 与恢复轮询直接冲突（必须解决）

既有断言写死了「常量不存在」「没有 `setInterval(...loadSummary())` 轮询」。本轮恢复的是**语义不同**
的轮询，按仓库既有惯例（AGENTS.md 与历次 CHANGELOG 的「诚实改写为等价断言」）就地改写，
而不是删掉测试或绕开它：

- `assert.doesNotMatch(client, /AUTO_REFRESH_MS/, ...)` → 改为
  `assert.doesNotMatch(client, /AUTO_REFRESH_MS/, 'the OLD unconditional 12s poll constant is gone')`
  并补 `assert.match(client, /const CHANGES_POLL_MS = 12000/, 'the quiet poll has its own constant')`。
  新常量换名正是为了让「旧常量已死」这条断言继续成立、不与新机制同名混淆。
- `assert.doesNotMatch(client, /setInterval\(\(\) => \{[\s\S]{0,400}loadSummary\(\)/, ...)` →
  改为钉住新的无感契约：`assert.match(client, /loadSummary\(null, \{ quiet: true \}\)/, ...)`、
  `assert.match(client, /layout\.activeTab !== 'changes'/)`、
  `assert.doesNotMatch(<轮询 effect 切片>, /guard\(|trace: true|fetchRemote/)`、
  `assert.match(client, /before !== '' && after === before/)`（指纹不变零写入）。
- 首帧「权限」徽标与原子替换的三条断言（`:2958-2964`）保持不变，且 quiet 模式必须继续满足它们。

### 4.2 `scripts/selection-probe.mjs` 9e 的历史回归断言

`:511-535` 断言「外部终端提交 ≤22s 自动进历史」，那是旧 `headRef` + 12s poll 重拉
`loadCommits` 的能力。D4 明确不重拉历史，因此该断言在本轮**不保证通过**。
按用户澄清（仅变更 Tab）为准，不改动探针、不在本轮安排后续阶段工作，作为已知遗留风险
在 §7.6 写明影响与建议。

### 4.3 装载形态与用户实例

CHANGELOG 上一轮已实证：用户实例装的是 tarball、`node_modules` 为**副本**，本轮是纯客户端半改动。
按 AGENTS.md 纪律：不改实例里的 `node_modules`/profile/tgz、不替用户重启 `dsh web`、不起隔离
实例；只在收尾提示「重打 tarball → 重装 bundle → 由用户自己硬刷新页面」。

### 4.4 实现期新发现的两处冲突（复审 round 2 补记）

设计阶段的确证表无法预见新增代码字面量与既有测试的隐式耦合，实现期真实跑测试后暴露两处，均已就地修复并补断言：

1. `summaryFingerprintOf` 初版用 `].join('|')` 拼字段，而 `tests/smoke.mjs:675` 用
   `client.indexOf('].join(')` 定位 CSS 数组结尾 —— 新字面量出现在 CSS 之前，切片变空，
   `the rc.2 surface contract` 的半径断言失败。**处置**：改为先声明 `const fields = [...]` 再
   `fields.join('|')`，不引入任何 `].join(` 字面量；这不是设计取舍，是与既有测试工具链的兼容修正。
2. smoke 新增组原用 `client.slice(indexOf('const moreMenu = (event)'), indexOf('openMenuAt(event, ['))`
   与 `client.slice(indexOf('/* 「变更」Tab 的无感自动刷新'), indexOf('const run = useCallback'))`
   两个切片，前者终点命中了更早的组件、后者因 effect 移到 `run` 之后而落空；且注释里的
   `guard`/`trace`/`fetchRemote` 字样被 `doesNotMatch` 误命中。**处置**：菜单切片改为固定长度
   1800，轮询切片从 `indexOf('useEffect(() =>', pollStart)` 起到 `pollStart + 2600`，只检查代码
   而非注释；并补 `indexOf('const removePendingMany = useCallback') < pollStart` 的顺序断言。

另有一处已写入 §3 的**顺序硬约束**：轮询 effect 的依赖数组引用 `removePendingMany`，初版放在
旧注释处（该声明之前）时 `scripts/ssr-check.mjs` 真渲染报
`ReferenceError: Cannot access 'removePendingMany' before initialization`（AGENTS.md 不变量 12），
已移到声明之后，四座位复跑 OK。

## 5. 决策 ↔ 需求/约束 反向追溯（每个决策都要能追回来源）

| 决策 | 来源（需求 / 澄清 / 已知约束） |
|---|---|
| D1 | req/1 + 分析记录「N 与 run() 集合严格一致」+ `2223e2c` 建立的 `visibleChangeCountOf` 四组口径 |
| D2 | req/2 三小句（自动消失 / 自动出现 / 不影响体验）+ `45fcd53` 已落地的原子替换 + AGENTS.md 不变量 12 |
| D3 | 用户澄清② + req/2「提交后自动消失」+ `v0.37.9` 的 ignoredPaths 保留语义 |
| D4 | 用户澄清① + req/2「『变更』打开后」+ `normalizeLayout` 的 activeTab 归一化 |
| D5 | req/2 的歧义「自动加进来展示」采用的解释（§0.3）+ 宿主半零改动约束 |

无「无来源的决策」；§3 的落点表、§4 的冲突解决、§6 的表态都是上述决策的实施约束，不是独立决策。
`CHANGES_POLL_MS = 12000` 沿用旧值不是决策，是「没有理由改间隔」的默认值，理由见 D2 备选项 1
与 D4 备选项 3。

## 6. 影响面与逐条表态（既没说做也没说不做的，全部表态）

| 项 | 表态 | 理由 |
|---|---|---|
| 手动刷新按钮（`railActions` 的 `refresh`） | **保留，不改** | 用户要的是「自动刷新」，不是替代手动刷新 |
| `refresh()` / `run()` / `guard()` | **不改** | quiet 只在 `loadSummary` 内部生效，非 quiet 路径逐字保持 |
| 首屏缓存 `readPaintPage` / `writePaintPage` | **不改** | 轮询不调 `refresh()`，不写缓存 |
| `showIgnored` 切换 | **允许重建定时器，不改** | `loadSummary` 依赖含 `showIgnored`，其身份变化会使 effect 重建；这只是重置 12s 计时，无功能影响 |
| 顶栏 ahead/behind chip | **跟随 summary 原子替换，但不重拉 branches** | summary 自带 ahead/behind/branch；不额外请求 |
| 分支树 / 提交历史 / 提交图谱 | **不自动更新** | 用户澄清①；见 §7.6 |
| 已打开的 diff patch | **不自动刷新** | 避免用户正在看的补丁被换掉；双击/单击照旧 |
| `changeSelection` 失效键清理 | **沿用既有 `useEffect([summary, pendingPaths])`** | summary 原子替换与 `removePendingMany` 都会触发它；它按四组 alive 集合 + `pending:path` 求存活，D3 清理后 `pending:<stale>` 键会被一起清掉，不产生幽灵选中，无需新增逻辑 |
| `pendingPathsRef` 与 `pendingPaths` 一致性 | **渲染期同步赋值**，写回一律走 `removePendingMany`/`togglePending`/`removePendingAll` 等既有路径 | ref 只是只读快照，不构成第二套持久化，避免与 `PENDING_KEY` 漂移 |
| `pendingRowsOf` 的最小 `{path}` 兜底 | **不改** | 清理后陈旧路径不再进集合；忽略/边界场景仍按既有语义显示 |
| `diffSeedOf` / `showDiff` | **不改** | 本轮不动 diff 链路 |
| 词典（21 门键集） | **零新键** | 不新增任何文案（复用 `menu.pendAddN`），遵守 AGENTS.md 不变量 10 |
| `PENDING_KEY` / `LAYOUT_KEY` / `PANES_KEY` / `LINEDIFF_KEY` schema | **不改** | 无数据格式迁移 |
| `confirm: true` / 写队列 / 撤回栈 / 信任围栏 / `WRITE_METHODS` | **不改** | 纯客户端只读轮询，不新增方法与路由 |
| 宿主半 `src/host/*` | **不改** | D5 |
| 版本号 / `dsh.plugin.json` / README / AGENTS.md / openspec 归档 | **不改** | 本轮不发版、不改契约文档 |
| 用户实例 / tarball / 隔离实例 | **不动**，只提示用户 | §4.3、AGENTS.md 纪律 |
| 轮询在 `menu`/`dialog`/`picker` 打开时 | **不跳过** | 浮层是面板内定位（不变量 13），列表更新不会移动它；加判断会扩大依赖面 |
| 轮询在 `busy === true` 时 | **不跳过**（理由见 D4） | `inFlight` + 宿主写队列已足够 |
| 轮询失败 | **静默吞掉**，不写 `error`/`errorCode`、不弹 banner、不触发 trace | 「不影响体验」；下一次 tick 会重试 |
| `scripts/layout-probe.mjs` / `scripts/selection-probe.mjs` 真机验证 | **本轮不跑**，如实标注 | 需干净隔离实例（独立 `DSH_HOME` + 3099 + 发布版 CLI），本轮环境不具备；见 §7.6 |
| `tests/api.test.mjs` 既有基线失败（`pull-diverged`） | **不修**，与本轮无关 | 历次 CHANGELOG 已实证为 git 2.56.1 文案变化导致的既有失败 |

## 7. 边界与风险

### 7.1 明确不做的事（逐条理由）

fs watcher / WebSocket 推送（D5 备选项 1）、历史与分支树的自动刷新（用户澄清①）、把间隔做成
可配置（D4 备选项 3）、按文件 mtime 的增量 diff（D5 备选项 2）、省掉 `stats` 请求（D5 备选项 3）、
新增词典键或设置卡面（§6）、改宿主半或新增路由（D5）、重拉 `loadCommits`/`loadBranches`（D4）、
替用户重启实例或改实例文件（§4.3）。

### 7.2 容易被当作范围、但明确排除的事

「外部提交也要自动出现在历史 Tab」（`selection-probe` 9e）、「切分支后分支树自动高亮」、
「打开中的 diff 自动重算」、「把自动刷新做成开关」、「给轮询加可见的刷新中提示」——
全部排除，前三条属用户澄清①的范围外，后两条会新增文案/设置面且违背「不影响体验」。

### 7.3 最坏后果与影响范围

- 轮询 effect 若在渲染期访问 TDZ 中的符号或抛错，会被 better-sidebar 错误边界吞掉**整个 Git 面板**
  （AGENTS.md 不变量 12 与既有 `t is not a function` 事故同款）。因此 effect 必须声明在
  `loadSummary`/`removePendingMany`/`pendingPathsRef` 之后，`SSR` 自检与 `npm test` 是必跑项。
- `summaryFingerprintOf` 若漏掉关键字段 → 外部改动判不出来（自动刷新沉默失效，退回手动刷新，
  无数据损失）；若纳入机制字段（`statsDeferred`）→ 每 12s 一次假变化与列表重绘，正是用户投诉
  的现象复发。
- `pendingStaleOf` 若误判 → 用户手工标记的待提交路径被清掉，影响该仓库的 `PENDING_KEY`
  内容和下一次 pathspec 提交；不触及 git 仓库本身，重新标记即可恢复。
- 影响范围始终限于本插件面板 + 该会话/仓库的浏览器本地存储；不写 git 仓库、不发网络请求、
  不改宿主状态。

### 7.4 回退路径与不可逆部分

- 整体回退 = revert 本轮对 `src/client.js` 与 `tests/smoke.mjs` 的改动（纯客户端渲染层，无
  schema 迁移、无已发布接口语义变更、无宿主半改动）。
- **不可逆部分单独标出**：D3 会从 `PENDING_KEY` 删除陈旧路径，这是浏览器本地数据的**内容删除**；
  回退代码不会把已删的标记写回来。处置：该行为只在「路径已从 `summary.changes` 五组消失」时
  触发，即用户标记的目标已不存在，无信息价值；若用户仍需它，重新「添加至待提交」即可。
  `PENDING_KEY` 的 **schema 不变**，因此不构成数据格式迁移。

### 7.5 安全与权限边界

轮询只调用既有的 `request('summary')` / `request('stats')`，两者都经过宿主 `isTrusted(req)` 信任
围栏（AGENTS.md 不变量 5），且是**只读方法**，不在 `WRITE_METHODS` 里（不变量 16），
不新增路由、不新增 `confirm: true` 需求（不变量 4）、不碰 argv 拼接与 `requireAbsolute`/
`requireRef`/`requireRelativePath` 校验（不变量 3）、不改 `diagnostics` 的只读旁路（不变量 21）、
不替用户重启实例（AGENTS.md 环境纪律）。`removePendingMany` 只写 `localStorage` 的 `PENDING_KEY`
（既有 `try/catch` 静默降级），无凭据、无文件访问、无跨站请求。

### 7.6 已知遗留风险与假设

1. **假设**：`props.visible` 在面板被收起时可靠为 `false`。已确证它在 `src/client.js:20872`
   传入且 `:16693`/`:17507` 有 `revealVisibleRef` 同步，但 better-sidebar 通道是否总传 false
   未在仓库内确证。**绕开**：`layout.activeTab` 是主判据且由 `normalizeLayout` 归一化；即使
   `props.visible` 恒为 true，最坏也只是面板挂着但不在前台时多几个只读 `summary` 请求，
   不会产生 UI 变化或数据写入。确认方式：真机探针里读 `document.querySelector('.dig-root')`
   的可见性同时观察 `CHANGES_POLL_MS` 周期内的 `summary` 请求数。
2. `scripts/selection-probe.mjs` 9e 的历史回归断言在本轮不保证通过（§4.2）。影响：真机跑完整
   探针时会多一条失败；建议按新语义把该断言改为「手动刷新后外部提交进入历史」，本轮不改探针。
3. `scripts/layout-probe.mjs` / 真机 DOM 验证本轮环境不具备（需独立 `DSH_HOME` + 3099 +
   发布版 CLI）。替代证据：`node --check`、smoke 直驱三个纯函数拿真实返回值、SSR 四座位、
   `npm test`、`git diff --check`。
4. `tests/api.test.mjs` 的 `pull-diverged` 既有基线失败与本轮无关。
5. 轮询仍是 12s 最终一致，不是实时；用户若在两次 tick 之间提交并立刻看面板，最多等一个周期。
   这是「自动刷新」语义的固有取舍，不引入 fs watcher（D5）。

## 8. 验证

- `node --check src/client.js` 全绿；
- `node --test tests/smoke.mjs` 新增 v0.38.4 组，直驱 `pendingAddPathsOf` / `summaryFingerprintOf` /
  `pendingStaleOf` 拿**真实返回值**：pending 排除、四组口径、重复路径去重、空/坏输入、
  指纹稳定性与字段逐一变化、`statsDeferred`/`ignoredTruncated` 排除、stale 与 `pendingRowsOf` 联动；
  并钉住 `pend-all` 接线（N 与 run 同源）、quiet 门控正则、轮询 effect 的三条件/无 guard/无 trace、
  `pendingPathsRef` 不在依赖数组里；§4.1 的两条旧断言诚实改写；
- `npm test`（smoke + api + graph 三层），`scripts/ssr-check.mjs` 四座位，`git diff --check`；
- CHANGELOG 记录修复、两组选择题结论与遗留风险；不新增版本号、不改 README。
