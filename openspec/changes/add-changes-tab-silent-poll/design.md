# add-changes-tab-silent-poll 技术设计

> 完整方案草稿在 `docs/plans/2026-12-07-menu-count-silent-auto-refresh-design.md`（§0 需求与歧义解释、§1 符号逐个确证、§3 落点、§4 现状冲突、§5 反向追溯、§6 逐条表态、§7 边界风险、§8 验证）。
> 本文件把五个决策按 `### D<n>` 形式固化，供 `tasks.md` 的 `(covers:)` 锚定，并自带取舍理由、否决备选、影响面、落点与边界，使不了解上下文的读者可独立判断。
> 已按 21 项复核（含复审 round 2，对照实现后代码逐个确证符号与位置）就地改写。

## 0. 需求、澄清与采用的解释

- **req/1**（objective 第 1 条）：⋯ 菜单「添加 XX 个文件至『待提交』」的 N 没有排除已加入待提交区的文件。
- **req/2**（objective 第 2 条）：变更列表与待提交区不跟随其它 git 工具的提交（应自动消失）、不自动纳入外部新增改动（应自动出现）；旧自动刷新因「状态和变更数量在重算时状态变化明显有损用户」被移除（`45fcd53`），要求「变更打开后的自动刷新不要影响体验」。
- **用户澄清①**：仅当前「变更」Tab（`layout.activeTab === 'changes'`）且面板可见时轮询，切到历史/工作区 Tab 立即暂停。
- **用户澄清②**：外部提交后自动清理待提交区里已不存在的路径。
- **采用的解释**（不静默按自己的理解实现）：「打开」= Tab 可见且面板可见，**不是**面板挂载过或 fs watcher；「自动加进来」= 12s 轮询周期内的最终一致，**不是**实时推送；「不影响体验」的判据 = 指纹不变时零 React state 写入，且不走 `guard`/`trace`/`fetchRemote`、不重拉分支树与历史、不闪统计徽标、不弹错误横幅。被排除的解释：缩短间隔让它更快（放大旧重绘问题）、加「刷新中」提示（本身就在打扰）、顺便把 `scripts/selection-probe.mjs` 9e 的历史回归修回来（等于把自动刷新扩到全面板，违背澄清①）。需求歧义与矛盾的完整表见草稿 §0.3。

## 1. 根因与关键现状

- `Panel.moreMenu` 的 `allChangePaths = stagedPaths.concat(stageable.map(...))` 不读 `pendingPaths`，而 `ChangesPanel` 头部与扁平列表已用 `pendingIsMarked`/`visibleFlatRowsOf`/`visibleChangeCountOf` 排除 pending；`allChangePaths` 还缺 `conflicted` 组且重复路径会双重计数。
- `45fcd53` 同时做了两件事：`loadSummary` 改为**原子替换**（`lastStatsRef.current !== null` 时骨架帧不 `setSummary`）与**删除 12s 轮询**。即闪烁根因已修，轮询没有以新语义恢复 —— 本轮补的就是后者。
- `applyStats(data, statsPayload)` 未变形为时返回仍带 `statsDeferred: true` 的 `data`；指纹若纳入该机制字段，每次 quiet 轮询都会假变化。
- 两种 groups 参数形状不混用：`visibleFlatRowsOf`/`pendingRowsOf`/本轮三个新函数收 `[[key, entries], ...]`；`visibleChangeCountOf` 收 `[entries, ...]`。

## 2. 决策

### D1 ⋯ 菜单的 N 与实际动作同源，并统一到四组去重口径

**选了什么／落点**：`src/client.js` 的 `pending dedup core`（实现后 `:11546`）新增
`pendingAddPathsOf(groups, pendingPaths)`：按 `conflicted → staged → unstaged → untracked`
顺序输出**未被 `pendingIsMarked` 标记**且**按路径去重**的字符串数组；`Panel.moreMenu`
（实现后 `:19189` 起）的 `pendAddGroups` 只传这四组，`pend-all` 的 `label` 的 n 与
`run()` 循环**共用同一份 `pendAddPaths`**。

**为什么**：req/1 的字面缺口是「没排除已加入待提交的文件」，最小修法是过滤 pending；但只过滤
会让 `conflicted` 偏差与重复路径仍在、菜单与头部「变更 N」继续打架。统一到同一纯函数是最小且
可被 `tests/smoke.mjs` 直驱验证的修法。

**否决的备选**：①只在 `allChangePaths` 后加 `.filter(...)` —— 重复路径与 conflicted 偏差仍在，
且形成第二套口径；②用 `visibleChangeCountOf` 当 N —— 返回数量而非路径数组，`run()` 仍需另算集合，
且 groups 形状不同；③改 `ChangesPanel` 头部口径迁就菜单 —— 已在 `2223e2c` 与用户确认，改动面更大。

**影响面**：仅 `pending dedup core` 与 `pend-all` 一项。`c-all`/`c-all-amend`/`c-all-sign` 的
`disabled` 仍读 `allChangePaths`（「提交全部」= index 全部暂存 + `git add -A` 可纳入的改动，
与「待提交区」是两回事），头部「变更 N」、扁平列表、待提交区、Ctrl+A、选中清理均不改。

### D2 指纹驱动、原子替换、指纹不变零写入的无感轮询

**选了什么／落点**：`pending dedup core` 新增 `summaryFingerprintOf(data)`（实现后 `:11565`）；
`loadSummary`（实现后 `:17218`）签名改 `(onPhase, opts)`；模块常量 `CHANGES_POLL_MS = 12000`
（实现后 `:76`）。
- 指纹 = 固定顺序的 11 个标量（`repoRoot|cwd|head|branch|detached|upstream|ahead|behind|
  origin|operation|stashCount`） + 五组（`conflicted/staged/unstaged/untracked/ignored`）按
  `group|path` 字典序排好的 `[path,index,worktree,additions,deletions,binary]`；**排除**
  `statsDeferred`/`ignoredTruncated`/`worktrees`；坏输入返回 `''`。
- `quiet === true` 时：`phase` 强制 `null`（不触发 trace）、骨架帧不画；得到 `merged`（或
  `data`）后算 `before = summaryFingerprintOf(lastStatsRef.current)`，`quiet && before !== '' &&
  after === before` 则**不 `setSummary`、不写 `lastStatsRef`、返回 `null`**。`before === ''`
  （首屏竞态/坏数据）不跳过，否则第一次外部变化被永久丢弃。其余路径照旧原子替换。
- `catch` 分支不变（`phase` 为 null 时不会抛）；quiet 调用的失败由轮询 `catch` 静默吞掉，
  **不调用 `guard`**，因此不设 `setBusy(true)`、不写 `error`/`errorCode` 横幅。

**为什么**：`45fcd53` 已修掉闪烁根因，正确做法不是把旧轮询加回来，而是让轮询**只在仓库状态真的
变化时**才产生一次 React 更新；指纹是判定「真的变化」的唯一门控，且必须包含五组路径与 ±，
否则 req/2 的「外部改动自动出现」「提交后自动消失」都判不出来。门控必须放进 `loadSummary`，
因为 `setSummary` 发生在它内部，轮询拿不到这个写时机。

**否决的备选**：①恢复旧 `setInterval` + 无条件 `loadSummary()` —— 正是用户报错的实现；
②只比对 `head|branch`（旧 `headRef` 签名法）—— 外部修改工作树、`git add`、stash、冲突都不改
HEAD，req/2 失效；③`JSON.stringify` 全量 —— 字段顺序/`worktrees`/`statsDeferred` 造成大量假变化；
④额外发一次「探针」`summary` 再决定是否加载 —— 多一次 spawn 且探针与结果间有竞态；
⑤把 quiet 塞进 `refresh()` 的 `opts` —— 会改变手动刷新/写操作后的刷新语义。

**影响面**：`pending dedup core`、`loadSummary`、新增轮询 effect 与 `pendingPathsRef`。
`refresh()` 仍以 `loadSummary(phase)` 调用（唯一调用点，实现后 `:17335` 附近）、
`run()`/`guard()`/`writePaintPage`/首屏缓存/手动刷新按钮全部不变。宿主半零改动。
轮询只发既有 `summary`（`stats: false`）与 `stats` 两个只读请求。

### D3 自动清理已消失的待提交标记

**选了什么／落点**：`pending dedup core` 新增 `pendingStaleOf(groups, pendingPaths)`（实现后
`:11593`），返回在五组（**含 ignored**）里都找不到的标记路径，顺序跟随 `pendingPaths`；轮询在
指纹变化后调用既有 `removePendingMany(stale)`（实现后 `:17472`，一次 set + 一次
`writePendingMap`）。

**为什么**：用户澄清②明确要求自动清理。待提交路径在 `pendingRowsOf` 里以最小 `{ path }` 兜底
显示；外部提交把它从 `summary.changes` 抹掉而不清标记，就会一直以幽灵行占着待提交区，且下次
pathspec 提交会因路径不存在失败。清理只在指纹变化后触发是充分的：pending 路径从五组消失本身
就是五组内容变化、必然改指纹，不存在「指纹没变但标记已陈旧」的窗口。`ignored` 纳入查找是为
不误清「被忽略但用户仍显式标记」的路径（`v0.37.9` 的 `ignoredPaths` 语义）。

**否决的备选**：①每次轮询无条件清理 —— 违背「指纹不变零写入」；②在 `run('commit')` 成功分支
顺带清理 —— 覆盖不了用户强调的「其它 git 管理工具」；③保留标记只在 UI 隐藏幽灵行 —— pathspec
提交仍带不存在的路径，且与澄清②相反。

**影响面**：`pending dedup core` 与轮询 effect；`PENDING_KEY` **schema 不变**（仍是
`{ [repoRoot]: string[] }`，只是内容少陈旧项）；`removePendingMany`/`togglePending`/
`removePendingAll`/`run('commit')` 清空逻辑一字不动。这是本变更唯一会写浏览器本地存储的行为
变化，也是唯一不可逆部分（内容删除，回退代码不写回已删标记；重新「添加至待提交」即可恢复）。

### D4 仅「变更」Tab 且面板可见时轮询

**选了什么／落点**：`Panel` 内新增 `pendingPathsRef`（实现后 `:16660`，渲染期同步赋值），
轮询 effect（实现后 `:17495`）条件为
`props.visible !== true || layout.activeTab !== 'changes' || repoRoot === null` 时直接返回；
`CHANGES_POLL_MS` 驱动 `setInterval`，带 `inFlight` 去重，`clearInterval` 在 cleanup；
依赖数组 `[props.visible, layout.activeTab, repoRoot, loadSummary, removePendingMany]`
**不含 `pendingPaths`**（否则每次标记/清理都销毁重建定时器）。
effect **必须声明在 `removePendingMany`/`removePendingAll`（`:17472`/`:17480`）之后**、
`mergeWithMode`（`:17520`）之前 —— AGENTS.md 不变量 12，SSR 真渲染曾实证违反即报
`ReferenceError: Cannot access 'removePendingMany' before initialization`。

**为什么**：直接来自用户澄清①，同时把请求量压到最低。`layout.activeTab` 是 `normalizeLayout`
归一化过的 `UGIT_TAB_IDS` 值，坏文档回落到 `'changes'`，不会出现条件永远 false 导致自动刷新
沉默失效。`busy === true` 时不额外跳过：`inFlight` 已防止轮询自身堆叠，`loadSummary` 只读且宿主
`withRepoLock` 只排队写方法，写操作结束后的 `run() → refresh()` 会拿到最新状态；加 `busy` 依赖
反而让定时器在每次写操作时重建、制造节奏抖动。

**否决的备选**：①面板可见即轮询（含历史/工作区 Tab）—— 用户明确排除；②用
`document.visibilityState`/焦点事件再节流 —— `props.visible` 已是面板级可见性，加一层全局可见性
既非需求也难以直驱验证；③把间隔做成设置项 —— 需求未提，且会新增词典键与设置卡面。

**影响面**：仅新增 effect 与 ref；`layout`/`normalizeLayout`/`UGIT_TABS`/`UgitTopbar`/分区模型
只读不改。

### D5 不引入 fs watcher，复用既有两阶段 `summary`

**选了什么／落点**：数据来源就是 `loadSummary` 内既有的
`request('summary', Object.assign({}, base, { ignored: showIgnored, stats: false }))` +
`request('stats', base)` 经 `applyStats` 合并；无新宿主方法、无新路由、无文件监听、无
WebSocket 推送。`summary` 的 `git status --porcelain` + `numstat` 已覆盖外部提交（HEAD 变 +
路径消失）、外部修改（路径出现或 ± 变化）、外部 `git add`/`reset`（index/worktree 变）、切分支/
stash/冲突（head/branch/operation/stashCount 变）。

**为什么**：需求说「自动刷新」不是「实时监控」；引入 watcher 需宿主半新增能力（跨平台、忽略规则、
节流），与「不影响体验」「宿主半零改动」都冲突。

**否决的备选**：宿主侧 `fs.watch` + 推送；客户端按文件 mtime 的增量 diff；把 `stats` 从轮询里
省掉（± 变化本身就是用户要看到的「状态变化」，省掉会退回「权限徽标」老路）。

**影响面**：无新宿主能力；`src/host/*` 零改动；`isTrusted` 信任围栏与 `WRITE_METHODS` 不变。

## 3. 决策 ↔ 需求/约束 反向追溯

| 决策 | 来源 |
|---|---|
| D1 | req/1 + 分析记录「N 与 run() 集合严格一致」+ `2223e2c` 建立的 `visibleChangeCountOf` 四组口径 |
| D2 | req/2 三小句（自动消失/自动出现/不影响体验）+ `45fcd53` 已落地的原子替换 + 不变量 12 |
| D3 | 用户澄清② + req/2「提交后自动消失」+ `v0.37.9` ignoredPaths 保留语义 |
| D4 | 用户澄清① + req/2「『变更』打开后」+ `normalizeLayout` 的 activeTab 归一化 |
| D5 | §0 对「自动加进来展示」采用的解释 + 宿主半零改动约束 |

无「无来源的决策」；§4 冲突解决、§5 表态、§6 边界都是上述决策的实施约束，不是独立决策。
`CHANGES_POLL_MS = 12000` 是「没有理由改间隔」的默认值，不是决策（理由见 D2 备选①、D4 备选③）。

## 4. 与仓库现状的冲突解决（逐个确证，非凭记忆）

| 冲突 | 处置 |
|---|---|
| `tests/smoke.mjs:2966-2967` 断言 `AUTO_REFRESH_MS` 不存在且无 `setInterval(...loadSummary())` 轮询 | 新常量换名 `CHANGES_POLL_MS`，旧断言诚实改写为「旧常量已死 + quiet 契约」等价断言（草稿 §4.1） |
| `scripts/selection-probe.mjs` 9e「外部提交 ≤22s 自动进历史」 | 与澄清①冲突，以澄清为准，不改探针，作为遗留风险列出（草稿 §4.2） |
| 设计伪代码曾引用不存在的 `changeGroupsOf` | 改用字面量 groups；`pendingPathsRef` 为本变更新增（草稿 §1.3） |
| `summaryFingerprintOf` 初版写 `].join('|')`，被 `tests/smoke.mjs:675` 的 `client.indexOf('].join(')` 提前命中，CSS 切片变空、rc.2 半径断言失败 | 改为 `fields.join('|')`；smoke 的轮询切片改为注释起点 + 固定长度并对代码而非注释做 `doesNotMatch` |
| SSR 真渲染抓出 `removePendingMany` 的 TDZ（不变量 12） | effect 移到该声明之后，补 smoke 顺序断言 |
| 装载形态：用户实例 `node_modules` 为副本（上一轮 CHANGELOG 实证） | 纯客户端改动，只提示「重打 tarball → 重装 bundle → 由用户自己硬刷新」，不替用户重启 `dsh web` |

## 5. 影响面与逐条表态

| 项 | 表态 | 理由 |
|---|---|---|
| 手动刷新按钮、`refresh()`/`run()`/`guard()`、首屏缓存 `readPaintPage`/`writePaintPage` | **不改** | quiet 只在 `loadSummary` 内部生效；轮询不调 `refresh()`，不写缓存 |
| `showIgnored` 切换 | **允许重建定时器，不改** | `loadSummary` 依赖含 `showIgnored`，只重置 12s 计时 |
| 顶栏 ahead/behind chip | **跟随 summary 原子替换，不重拉 branches** | summary 自带 ahead/behind/branch |
| 分支树 / 提交历史 / 提交图谱 / 已打开的 diff patch | **不自动更新** | 澄清①；避免用户正在看的补丁被换掉 |
| `changeSelection` 失效键清理 | **沿用既有 `useEffect([summary, pendingPaths])`** | summary 原子替换与 `removePendingMany` 都会触发它；它按四组 alive 集合 + `pending:path` 求存活，清理后 `pending:<stale>` 键会被一起清掉，不产生幽灵选中，无需新增逻辑 |
| `pendingPathsRef` 与 `pendingPaths` 一致性 | **渲染期同步赋值**，写回一律走 `removePendingMany`/`togglePending` 等既有路径 | ref 只读快照，不构成第二套持久化，避免与 `PENDING_KEY` 漂移 |
| `pendingRowsOf` 最小 `{path}` 兜底、`diffSeedOf`/`showDiff` | **不改** | 清理后陈旧路径不再进集合；本轮不动 diff 链路 |
| 词典（21 门键集）/ `PENDING_KEY`/`LAYOUT_KEY`/`PANES_KEY`/`LINEDIFF_KEY` schema | **零新键、不改** | 复用 `menu.pendAddN`；无数据格式迁移（不变量 10） |
| `confirm:true`/写队列/撤回栈/信任围栏/`WRITE_METHODS`/宿主半 | **不改** | 纯客户端只读轮询（不变量 4/5/16/21、D5） |
| 版本号/`dsh.plugin.json`/README/AGENTS.md/既有 openspec 归档 | **不改** | 本轮不发版、不改契约文档 |
| 用户实例/tarball/隔离实例 | **不动**，只提示用户 | §4 |
| 轮询在 `menu`/`dialog`/`picker` 打开时、`busy === true` 时 | **不跳过** | 浮层面板内定位（不变量 13）；`inFlight` + 写队列已足够 |
| 轮询失败 | **静默吞掉** | 不写 error/errorCode、不弹 banner、不触发 trace；下一 tick 重试 |
| `scripts/layout-probe.mjs` / `scripts/selection-probe.mjs` 真机验证 | **本轮不跑**，如实标注 | 需干净隔离实例（独立 `DSH_HOME` + 3099 + 发布版 CLI），本轮环境不具备 |
| `tests/api.test.mjs` 既有基线失败（`pull-diverged`） | **不修** | git 2.56.1 文案变化，历次 CHANGELOG 已实证与本轮无关 |

## 6. 边界与风险

#### 6.1 明确不做与容易被当作范围但排除的事

**明确不做**（逐条理由见 D5 与 §5）：fs watcher / WebSocket 推送、历史与分支树自动刷新、
间隔可配置、按 mtime 增量 diff、省掉 `stats`、新增词典键或设置卡面、改宿主半或新增路由、
重拉 `loadCommits`/`loadBranches`、替用户重启实例或改实例文件。

**容易被当作范围但明确排除**：「外部提交也要自动出现在历史 Tab」（`selection-probe` 9e，
属澄清①范围外）、「切分支后分支树自动高亮」、「打开中的 diff 自动重算」、「把自动刷新做成开关」、
「给轮询加可见的刷新中提示」（后两者会新增文案/设置面且违背「不影响体验」）。

#### 6.2 最坏后果与影响范围

- effect 若在渲染期访问 TDZ 符号或抛错，会被 better-sidebar 错误边界吞掉**整个 Git 面板**
  （不变量 12 与既有 `t is not a function` 事故同款）→ 故声明顺序是硬约束，SSR 与 `npm test`
  是必跑项。
- 指纹漏关键字段 → 外部改动判不出来（自动刷新沉默失效，退回手动刷新，无数据损失）；
  纳入机制字段 → 每 12s 一次假变化与列表重绘，正是用户投诉的现象复发。
- `pendingStaleOf` 误判 → 用户手工标记的路径被清掉，影响该仓库 `PENDING_KEY` 内容与下一次
  pathspec 提交；不触及 git 仓库本身，重新标记即可恢复。
- 影响范围始终限于本插件面板 + 该会话/仓库的浏览器本地存储；不写 git 仓库、不发网络请求、
  不改宿主状态。

#### 6.3 回退路径与不可逆部分

整体回退 = revert 本轮对 `src/client.js` 与 `tests/smoke.mjs` 的改动（纯客户端渲染层，
无 schema 迁移、无已发布接口语义变更、无宿主半改动）。**不可逆部分单独标出**：D3 从
`PENDING_KEY` 删除陈旧路径是浏览器本地数据的**内容删除**，回退代码不会把已删标记写回来；
处置 = 该行为只在「路径已从五组消失」时触发，即目标已不存在、无信息价值，重新「添加至待提交」
即可恢复。`PENDING_KEY` schema 不变，不构成数据格式迁移。

#### 6.4 安全与权限边界

轮询只调用既有 `request('summary')`/`request('stats')`，两者都经宿主 `isTrusted(req)` 信任围栏
（不变量 5），且是**只读方法**、不在 `WRITE_METHODS`（不变量 16）；不新增路由、不新增
`confirm: true` 需求（不变量 4）、不碰 argv 拼接与 `requireAbsolute`/`requireRef`/
`requireRelativePath`（不变量 3）、不改 `diagnostics` 只读旁路（不变量 21）、不替用户重启实例。
`removePendingMany` 只写 `localStorage` 的 `PENDING_KEY`（既有 `try/catch` 静默降级），
无凭据、无文件访问、无跨站请求。

#### 6.5 已知遗留风险与假设

1. **假设**：`props.visible` 在面板被收起时可靠为 false。已确证 `src/client.js:20872` 传入、
   `:16693`/`:17507` 有 `revealVisibleRef` 同步，但 better-sidebar 通道是否总传 false 未在仓库内
   确证。**绕开**：`layout.activeTab` 是主判据且由 `normalizeLayout` 归一化；即使恒为 true，
   最坏只是面板挂着但不在前台时多几个只读 `summary` 请求，不产生 UI 变化或数据写入。
   确认方式：真机探针里读 `document.querySelector('.dig-root')` 可见性并观察一个
   `CHANGES_POLL_MS` 周期内的 `summary` 请求数。
2. `scripts/selection-probe.mjs` 9e 的历史回归断言本轮不保证通过（§4）。影响：真机跑完整探针
   会多一条失败；建议按新语义把该断言改为「手动刷新后外部提交进入历史」，本轮不改探针。
3. `scripts/layout-probe.mjs` / 真机 DOM 验证本轮环境不具备。替代证据：`node --check`、
   smoke 直驱三个纯函数拿真实返回值、SSR 四座位、`npm test`、`git diff --check`。
4. `tests/api.test.mjs` 的 `pull-diverged` 既有基线失败与本轮无关。
5. 轮询仍是 12s 最终一致，不是实时；两次 tick 之间提交并立刻看面板最多等一个周期。这是
   「自动刷新」语义的固有取舍，不引入 fs watcher（D5）。

## 7. 验证

- `node --check src/client.js` 与 `src/host/*.js` 全绿；
- `node --test tests/smoke.mjs` 96/0（v0.38.4 组直驱三个纯函数拿真实返回值 + 全部接线契约，
  含 `removePendingMany` 声明早于 effect 的顺序断言）；
- `npm test` 190 通过 1 失败，唯一 `tests/api.test.mjs:643 pull defaults to merge`
  （git 2.56.1 文案变化）为既有基线；
- `scripts/ssr-check.mjs` 用临时 `DSH_HOME` 软链 `react@18.3.1` /
  `react-dom@18.3.1_react@18.3.1` 真跑四座位全 OK（默认 profile 无可解析 react 时按设计跳过）；
- `openspec validate add-changes-tab-silent-poll --strict --json` 通过、18 个 Scenario 全覆盖；
- `git diff --check` 干净；CHANGELOG 的 `## Unreleased` 顶部已记录两点修复与遗留风险。
