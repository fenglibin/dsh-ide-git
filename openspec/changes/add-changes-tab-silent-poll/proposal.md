## Why

「变更」列表头部 ⋯ 菜单的「添加 N 个文件至『待提交』」计数没有排除已加入待提交区的文件，N 与实际点击后添加的路径集合不一致；同时「变更」列表与「待提交」区不跟随其它 git 工具对当前仓库的提交（应自动消失）、也不自动纳入外部新增改动（应自动出现）。此前的 12s 自动刷新因「状态和变更数量在重算时会导致状态变化明显有损用户」被整体移除（commit 45fcd53），但它同时落地的原子替换修复仍在。用户要求重新实现「变更打开后的自动刷新」且不影响体验。本变更改到了被 refresh() 与轮询共同引用的公共符号 loadSummary 的行为契约，故按 l2 走 OpenSpec 拆分。

## What Changes

- 在 pending dedup core 新增三个纯函数：pendingAddPathsOf（菜单 N 与 run 同源的四组去重路径）、summaryFingerprintOf（稳定指纹）、pendingStaleOf（已消失的待提交标记）。
- loadSummary 增 opts.quiet：指纹不变时零 state 写入，变化时才原子替换；正常刷新调用逐字不变。
- 新增 CHANGES_POLL_MS、pendingPathsRef 与仅「变更」Tab 且面板可见时生效的轮询 effect，指纹变化后复用 removePendingMany 清理陈旧标记。
- 宿主半、方法表、信任围栏、持久化 schema、21 门词典键集、confirm:true、撤回栈、分区模型、版本号与 README 不变。

## Capabilities

- `changes-tab-silent-poll`：变更 Tab 的无感自动刷新与待提交标记清理。
- `pending-menu-count`：⋯ 菜单「添加 N 个文件至待提交」计数口径。

## Impact

仅 src/client.js（客户端渲染层）与 tests/smoke.mjs、CHANGELOG.md；不新增宿主路由、不新增词典键、不新增持久化键、不改已发布接口语义。设计详见 docs/plans/2026-12-07-menu-count-silent-auto-refresh-design.md。
