## ADDED Requirements

### Requirement: 稳定指纹判定仓库状态变化

`summaryFingerprintOf(summary)` MUST 产出与 git 输出顺序无关的稳定字符串，纳入 11 个标量字段与五组条目的 path/index/worktree/additions/deletions/binary，且 MUST NOT 纳入 `statsDeferred` / `ignoredTruncated` / `worktrees` 等加载机制字段。坏输入 MUST 返回空串且不抛错。

#### Scenario: 同状态与顺序抖动

- **WHEN** 同一仓库状态两次调用，或五组条目顺序变化
- **THEN** 指纹字符串完全相等

#### Scenario: 机制字段变化不算仓库变化

- **WHEN** `statsDeferred` / `ignoredTruncated` / `worktrees` 改变而仓库状态不变
- **THEN** 指纹不变，quiet 轮询不写任何 state

#### Scenario: 外部改动与提交都能判定

- **WHEN** head/branch/ahead/behind/operation/stashCount 任一变化，或五组出现新路径、±统计变化、路径消失
- **THEN** 指纹变化，触发一次原子替换

### Requirement: quiet 加载在指纹不变时零状态写入

`loadSummary(onPhase, opts)` 的 `opts.quiet === true` MUST 强制 phase 为 null、不画骨架帧；当且仅当新完整 summary 与 `lastStatsRef` 指纹相同时 MUST 跳过 `setSummary` 与 `lastStatsRef` 写入并返回 null。首屏 `before === ''` MUST NOT 跳过。非 quiet 调用（refresh() 的 `loadSummary(phase)`）行为 MUST 逐字不变。

#### Scenario: 仓库无变化的一次轮询

- **WHEN** quiet 调用拿到的 merged 与上一份完整 summary 指纹相同
- **THEN** 不调用 setSummary、不写 lastStatsRef、返回 null，React 不产生任何更新

#### Scenario: 仓库真变化的一次轮询

- **WHEN** 指纹不同
- **THEN** 一次性 setSummary(merged)、写 lastStatsRef、返回 merged；列表与「变更 N」一起原子变化，不经过统计为空的骨架帧

#### Scenario: 首屏竞态

- **WHEN** `lastStatsRef.current` 无效导致 before 为空串
- **THEN** 正常落地原子替换，不因 quiet 而丢弃第一次外部变化

### Requirement: 仅「变更」Tab 的无感轮询

自动刷新 effect MUST 只在 `props.visible === true`、`layout.activeTab === 'changes'`、`repoRoot !== null` 三者同时成立时按 `CHANGES_POLL_MS` 生效；切 Tab/收起面板 MUST 立即 clearInterval。轮询 MUST NOT 经过 guard、MUST NOT 传 trace、MUST NOT 带 fetchRemote、MUST NOT 调用 loadBranches/loadCommits；失败 MUST 静默吞掉； MUST 带 inFlight 去重；依赖数组 MUST NOT 包含 pendingPaths。

#### Scenario: 切到历史 Tab

- **WHEN** `layout.activeTab` 变为 history
- **THEN** effect 清理定时器，不再发 summary/stats 请求

#### Scenario: 慢 summary 与请求失败

- **WHEN** 上一轮 quiet 调用尚未结束，或请求抛错
- **THEN** 不堆叠第二次调用、不弹 error 横幅、不闪 busy 徽标，inFlight 在 finally 复位

#### Scenario: 依赖数组求值顺序

- **WHEN** React 在渲染期求值该 effect 的依赖数组
- **THEN** `removePendingMany` 已声明（在 effect 之前），不触发 TDZ，SSR 四座位渲染成功

### Requirement: 自动清理已消失的待提交标记

指纹变化后，轮询 MUST 用 `pendingStaleOf` 求出五组（含 ignored）里已不存在的 pending 路径并复用 `removePendingMany` 清理。`ignored` 组 MUST 纳入存活查找，以免误清被忽略但用户仍显式标记的路径。

#### Scenario: 外部提交后标记消失

- **WHEN** 其它 git 工具提交了 `a.txt`，新 summary 五组里已无该路径
- **THEN** `pendingStaleOf` 返回 `['a.txt']`，`removePendingMany` 把它从 PENDING_KEY 移除，待提交区不再显示幽灵行

#### Scenario: 忽略路径的标记保留

- **WHEN** 某路径在 ignored 组且仍在 pendingPaths
- **THEN** 它不被判为 stale，v0.37.9 的 ignoredPaths 语义保持

### Requirement: 复用既有两阶段加载且不改宿主半

数据来源 MUST 仅为既有 `summary`（stats:false）与 `stats` 两个只读方法经 `applyStats` 合并；MUST NOT 新增宿主方法、路由、fs watcher 或 WebSocket 推送。宿主半、`WRITE_METHODS`、`isTrusted`、`confirm:true`、撤回栈、持久化 schema、21 门词典键集 MUST 不变。

#### Scenario: 宿主半零改动

- **WHEN** 检查本变更的 diff
- **THEN** src/host/*.js 无本轮改动，方法表与信任围栏未新增条目

#### Scenario: 旧无条件轮询常量仍不复活

- **WHEN** 运行 smoke 的契约断言
- **THEN** `AUTO_REFRESH_MS` 不存在而 `CHANGES_POLL_MS = 12000` 存在
