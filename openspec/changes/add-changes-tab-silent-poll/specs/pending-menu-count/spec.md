## ADDED Requirements

### Requirement: ⋯ 菜单的添加计数排除待提交文件

「变更」列表头部 ⋯ 菜单中的 `添加 {n} 个文件至"待提交"` 的 n 必须等于点击后真正加入待提交区的路径数量，且不得包含已在待提交区的路径。计数口径 MUST 与 `visibleChangeCountOf` 一致（conflicted/staged/unstaged/untracked 四组、不含 ignored），并按路径去重。

#### Scenario: 部分文件已进待提交区

- **WHEN** 四组共有 6 个唯一路径、其中 2 个已在 pendingPaths 里
- **THEN** `pendingAddPathsOf` 返回剩余 4 个路径，菜单 label 的 n 为 4，run() 只 togglePending 这 4 个路径
- **AND** 与 `visibleFlatRowsOf` 在同样 pending 过滤后剩下的行完全对应

#### Scenario: 同一路径同时出现在两组

- **WHEN** `both.txt` 同时出现在 conflicted 与 staged/unstaged 组
- **THEN** 输出数组中 `both.txt` 只出现一次，n 不重复计数

#### Scenario: 全部文件已进待提交区

- **WHEN** pendingPaths 覆盖四组全部唯一路径
- **THEN** `pendingAddPathsOf` 返回空数组，菜单不渲染 pend-all 项

#### Scenario: 忽略组与坏形状

- **WHEN** 调用方按契约只传四组 tracked，或某个 pair/entry 形状不合法
- **THEN** ignored 组绝不进入计数；坏形状被跳过且不抛错

### Requirement: 提交全部项保持原有语义

`c-all` / `c-all-amend` / `c-all-sign` 的 disabled 判定 MUST 继续使用 `allChangePaths`，不因待提交区集合而改变。

#### Scenario: 待提交区非空但 index 还有其它暂存内容

- **WHEN** 用户有 pending 标记且 `allChangePaths.length > 0`
- **THEN** `c-all` 仍可用，且提交的仍是 index 全部内容 + `git add -A` 可纳入的改动
