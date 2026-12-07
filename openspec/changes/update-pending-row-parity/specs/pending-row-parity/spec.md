## ADDED Requirements

### Requirement: 待提交行复用同一变更条目与行渲染器

待提交区 MUST 与「变更」列表来自同一份五组 `summary.changes` 条目（conflicted/staged/unstaged/untracked/ignored），并由同一个 `ChangeRow` 渲染，使文件类型图标、`dig-file-status-*` 状态字母、`dig-stat-add/del` 行数、`dig-stat-mode` 权限徽标、`title`、`dig-row-selected` 高亮全部同源。`pendingRowsOf(groups, pendingPaths)` SHALL 与 `visibleFlatRowsOf` 构成互补划分，按 `pendingPaths` 的 Set 迭代顺序输出、同路径多组取第一组；`summary` 里找不到的路径 MUST 用最小 `{ path }` 条目兜底，不得丢弃用户标记、不得改写 `PENDING_KEY` 内容。`ChangeRow` 的两个新 prop MUST 是可选的，未传时既有调用方行为不变。`changeItems` 条目的 `kind`/`key`/`h` MUST 保持不变，以不破坏窗口化、框选与 Shift 范围。

#### Scenario: 加入待提交后两区视觉一致

- WHEN 用户把一个变更文件右键「添加至待提交」
- THEN 该行从平铺变更列表消失、出现在底部待提交区，且待提交行显示与变更行同款的文件类型图标、状态字母、± 统计、权限徽标与悬停全路径

#### Scenario: 两区是同一份变更数据的互补划分

- WHEN 同一份五组变更数据同时交给 `visibleFlatRowsOf` 与 `pendingRowsOf`
- THEN 两者路径集合的并集等于全组路径、交集为空，且待提交行顺序跟随 `pendingPaths` 的迭代顺序

#### Scenario: 待提交行保留移出动作且无破坏性动作

- WHEN 待提交行渲染行尾动作
- THEN 只有一个 `dig-mini`「移出」按钮（`menu.pendRemove`，带 `stopPropagation`），不出现 stage/unstage/discard 按钮；单击选中、双击 diff、右键 `group==='pending'` 分支、Delete 纯待提交选中移出与分组头「全部移出」保持可用

#### Scenario: 陈旧或忽略路径仍可显示

- WHEN `pendingPaths` 含一个已不在 `summary.changes` 里的路径（被忽略的裸目录、提交后状态已变、历史手填）
- THEN 待提交区仍显示一行最小 `{ path }` 条目、不伪造状态与统计，且 `PENDING_KEY` 里的标记不被清除
- AND `ChangeRow` MUST NOT 因缺失 `index`/`worktree` 抛 `TypeError`（状态字母按字符串守卫后降级），整块面板不得被错误边界吞掉

### Requirement: 根因结论与生效边界

对 req/1 与 req/3 的核查 MUST 给出可复现的文件级证据（`git reflog` / `stat` 链接数 / `shasum` / 特征符号计数 / `.install-backup-*` 内容），并分别说明去重功能与「全部移出」功能在仓库 HEAD 与用户实例旧包中的存在状态。交付 MAY 给出「重打 tarball → 重装 bundle → 由用户自己刷新/重启」的步骤，但 MUST NOT 修改 `node_modules` 副本、profile `package.json`、`.pack/*.tgz`，MUST NOT 代劳重启 `dsh web`。

#### Scenario: 实例副本滞后被证据定位

- WHEN 用 `shasum -a 256` 比对实例 `src/client.js`、仓库 HEAD 与 `.dsh/instance-backup-1796126497/src/client.js`
- THEN 实例与备份哈希相同、与仓库 HEAD 不同，且 `visibleFlatRowsOf`/`pendRemoveAll`/`pendingIsMarked`/`visibleChangeCountOf` 在实例中命中数为 0，据此判定「不是升级回滚，而是副本未同步」

#### Scenario: 不代劳修改用户实例

- WHEN 本轮交付完成
- THEN 用户实例文件与运行中的 `dsh web` 进程保持原状，生效步骤只作为文字给出，由用户自己决定重启时机
