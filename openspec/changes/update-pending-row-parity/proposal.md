# 待提交行与「变更」行视觉对齐 + 实例滞后根因核查

## Why

用户反馈三条：①「变更」里的文件加到「待提交」后没有从变更列表消失，怀疑 dsh 升级回滚了插件修改；②待提交区文件列表样式与「变更」不同（没有文件图标、修改/新增状态图标、增加/减少行数），要求两区效果完全一样、只是移了一个区域；③「全部移出待提交区」功能看不到了，怀疑升级导致不展示。

核查结论：**不是 dsh 升级回滚插件代码**。仓库 HEAD `2223e2c`（12-01「待提交去重」）已实现 ①，`fadcd0f`（11-27）已实现 ③；用户实例依赖 11-26 打包的 `dsh-ide-git-0.36.0-ugit.tgz`（对应 `65af04f`），`node_modules/dsh-ide-git/src/client.js` 是链接数 1 的副本、sha256 与 12-01 的实例备份一致，12-04 的多次插件安装只改 profile 配置未重装该 tgz，所以实例落后 5 个提交。②则是仓库 HEAD 本身的问题：待提交区是手写第二套行 JSX（`inbox` 图标 + basename + minus），缺少 `ChangeRow` 的文件类型图标、状态字母、± 统计与权限徽标。

## What Changes

- 在 `src/client.js` 的 `pending dedup core` 块新增模块级纯函数 `pendingRowsOf(groups, pendingPaths)`：与 `visibleFlatRowsOf` 互补划分同一份五组真实 `summary.changes` 条目，按 pending 集合迭代顺序输出待提交行，summary 里找不到的路径用最小 `{ path }` 兜底。
- `ChangesPanel.changeItems` 的待提交循环由手写 JSX 改为 `E(ChangeRow, …)`，与 `entryRow` 同构；`ChangeRow` 加两个**可选** prop（`rowClass`、`pendingActions` + `onPendingRemove`），行尾只给一个「移出」按钮，不渲染 stage/discard。
- `tests/smoke.mjs` 新增直驱 `pendingRowsOf` 的测试与接线断言，把两条因手写 JSX 消失而失效的既有断言诚实改为等价断言；`CHANGELOG.md` 记录根因、改动、验证与遗留风险。
- 交付根因证据链与「重打 tarball → 重装 bundle → 由用户自己刷新/重启」的生效步骤，不改用户实例、不代劳重启。

## Capabilities

- `pending-row-parity`（新增）：待提交行复用同一份变更条目与同一个行渲染器，视觉/信息/交互与变更行同源；根因结论与生效边界作为验收证据。

## Impact

仅客户端渲染层 `src/client.js`、测试层 `tests/smoke.mjs`、文档层 `CHANGELOG.md` 与 `docs/plans/`。宿主半、`PENDING_KEY` schema、`togglePending`/`removePendingMany`/`removePendingAll`、pathspec 提交链路、21 门词典键集、`cordis.patch.yml`、版本号与用户实例文件均不动。完整方案见 `docs/plans/2026-12-07-pending-row-parity-design.md`。