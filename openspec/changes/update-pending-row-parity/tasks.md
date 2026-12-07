# 实现清单

> 顺序即执行顺序：根因证据（交付层，被后续结论依赖）→ 歧义与追溯（设计层）→ 纯函数（D1）→ 公共组件 prop（D2，依赖 D1 的调用方需求）→ 兜底条目的状态守卫（D2 的边界，依赖 D2 的 `ChangeRow` 定义）→ 冒烟与接线断言（D3，依赖 D1/D2）→ 契约防漂移断言（D3，依赖持久化与渲染接线已落地）→ SSR 自检（D3）→ 集成测试与基线复跑（D3）→ CHANGELOG（D3，依赖真实验证结果）→ OpenSpec 产物校验（D3）→ 交付收口（D5）。
> 每条只动一层、可独立判定完成；`(covers:)` 只引用真实存在的 `req/1–3`、`design/D1–D5` 与 `pending-row-parity` 的 `#### Scenario:` 名称。阶段顺序即依赖顺序，无循环依赖，照序执行不需回头补前置条件。

## 阶段 0 — 交付与设计层（前置，无依赖）

- [x] 【交付/核查】用 `git reflog` / `stat` 链接数 / `shasum` / 特征符号计数 / `.install-backup-*` 内容证明「不是 dsh 升级回滚、实例副本滞后 5 个提交」，并逐项确证 req/1 去重与 req/3 全部移出在仓库 HEAD 与实例旧包各自的存在状态；验收：最终回复给出可复现命令与结论、不改任何用户实例文件 (covers: req/1, req/3, design/D4, pending-row-parity/实例副本滞后被证据定位, pending-row-parity/不代劳修改用户实例)
- [x] 【设计层】写明 req/1 字面歧义、req/2「完全一样」与「必须能移出」冲突所采用的解释与被排除解释，给出 req/1-3 ↔ D1-D5 双向追溯表；验收：`docs/plans/2026-12-07-pending-row-parity-design.md` 的 §0.1 与 §0.2 存在且每条决策有来源 (covers: req/1, req/2, req/3, design/D5)

## 阶段 1 — 客户端渲染层（`src/client.js`）

- [x] 【客户端/纯函数】D1：`pending dedup core` 块新增 `pendingRowsOf(groups, pendingPaths)`，并把 `ChangesPanel.changeItems` 的待提交循环由手写 JSX 改为 `E(ChangeRow, …)`（与 `entryRow` 同构）；验收：`node --check src/client.js` 通过，且 `grep -n 'function pendingRowsOf\|for (const row of pendingRowsOf\|node: E(ChangeRow' src/client.js` 三处命中 (covers: req/2, design/D1, pending-row-parity/加入待提交后两区视觉一致, pending-row-parity/两区是同一份变更数据的互补划分, pending-row-parity/陈旧或忽略路径仍可显示)
- [x] 【客户端/公共符号】D2：`ChangeRow` 加 `rowClass` / `pendingActions` 两个可选 prop 与 memo 比较项；`ChangeRow` 被 `entryRow` 等广泛引用，可选 prop 保证既有调用方零变化；验收：`grep -n "props.pendingActions === true\|prev.rowClass === next.rowClass && prev.pendingActions === next.pendingActions" src/client.js` 命中，且待提交行尾只有 `t('menu.pendRemove')` 一个 `dig-mini`、无 stage/discard 按钮 (covers: req/2, design/D2, pending-row-parity/待提交行保留移出动作且无破坏性动作, pending-row-parity/加入待提交后两区视觉一致)
- [x] 【客户端/公共符号边界】`ChangeRow` 对 `pendingRowsOf` 的最小 `{path}` 兜底条目加 `index`/`worktree` 字符串守卫，避免 `NaN.trim()` 抛 `TypeError` 让面板被错误边界吞掉；验收：`grep -n "const index = typeof item.index === 'string'\|const worktree = typeof item.worktree === 'string'" src/client.js` 两处命中，且直驱 `ChangeRow` 渲染 `{path:'gone/'}` 输出含 `dig-file-status-M`、exit=0 (covers: req/2, design/D2, pending-row-parity/陈旧或忽略路径仍可显示)

## 阶段 2 — 测试层（严格依赖阶段 1）

- [x] 【验证层/冒烟与接线】D3 补 `tests/smoke.mjs`：新增直驱 `pendingRowsOf` 的 v0.38.1 test、把 v0.37.9:2993 与 v0.37.4:2869 两条失效断言改为等价断言、加 3 条状态字母守卫断言；验收：`node --test tests/smoke.mjs` 输出 `93` 通过 `0` 失败，且 21 门键集 / v0.38.0 去重 / v0.37.9 其余 8 条断言仍通过 (covers: req/2, design/D3, pending-row-parity/两区是同一份变更数据的互补划分, pending-row-parity/陈旧或忽略路径仍可显示, pending-row-parity/待提交行保留移出动作且无破坏性动作)
- [x] 【验证层/契约防漂移】D3 补 5 条跨边界契约断言：`PENDING_KEY` 键名不变、`readPendingMap()[repoRoot]` 读写同键、装载时非字符串元素过滤、`const paths = [...pendingPaths]` 与 `pendingRowsOf` 同源、`statsDeferred` 与 `entryRow` 同款；验收：`node --test tests/smoke.mjs` 仍 `93` 通过 `0` 失败且 `grep -c 'filter((path) => typeof path === .string.)' tests/smoke.mjs` ≥ 1 (covers: req/2, design/D3, pending-row-parity/两区是同一份变更数据的互补划分, pending-row-parity/陈旧或忽略路径仍可显示)
- [x] 【验证层/SSR】D3 跑 `node scripts/ssr-check.mjs`（临时 `DSH_HOME` 软链 `react@18.3.1`，跑完即删）；验收：四座位 `1017/1017/1017/218 chars - OK` 且退出码 0、临时目录无残留 (covers: req/2, design/D3, pending-row-parity/加入待提交后两区视觉一致)
- [x] 【验证层/集成与基线】D3 跑 `npm test` 与 `git diff --check`，并用 `git show HEAD:<files>` 造基线目录复跑失败用例；验收：`npm test` `186 tests / 185 pass / 1 fail`，唯一失败 `api.test.mjs:647 git-failed vs pull-diverged` 在 HEAD 基线复跑同样失败，`git diff --check` 无输出 (covers: req/2, design/D3, pending-row-parity/加入待提交后两区视觉一致)

## 阶段 3 — 文档与 OpenSpec 层（依赖阶段 2 的真实结果）

- [x] 【文档层】`CHANGELOG.md` 的 `## Unreleased` 下倒序新增一条，含根因结论、视觉对齐改动、边界守卫修复、验证命令与结果、遗留风险、设计文档链接；验收：`grep -n '2026-12-07' CHANGELOG.md` 命中且条目位于「待提交去重」之前 (covers: req/1, req/2, req/3, design/D3, pending-row-parity/实例副本滞后被证据定位)
- [x] 【OpenSpec 层】D3 保证 `openspec/changes/update-pending-row-parity/` 四件套自洽：`design.md` 三级标题只有 `### D1`–`### D5`（其余论证章节用 `##`）、`tasks.md` 恰 12 条唯一清单且每条带 `(covers:)`、`specs/pending-row-parity/spec.md` 的「陈旧或忽略路径仍可显示」含 `AND ChangeRow MUST NOT 因缺失` 的 `TypeError` 条款；验收：`grep -c '^### ' design.md` = 5、`grep -c '^- \[x\]' tasks.md` = 12、`grep -c 'AND .ChangeRow. MUST NOT' specs/pending-row-parity/spec.md` = 1、`openspec validate update-pending-row-parity --strict --json` 退出码 0 且 `summary.totals.failed` = 0 (covers: req/1, req/2, req/3, design/D3, pending-row-parity/陈旧或忽略路径仍可显示, pending-row-parity/实例副本滞后被证据定位)

## 阶段 4 — 交付收口

- [x] 【交付/边界】D5 给出「重打 tarball → 重装 bundle → 由用户自己刷新/重启」步骤、明确不做清单与 5 项遗留风险（实例仍旧包、layout-probe 未跑、pull 基线失败、FileTypeIcon 降级、兜底条目无统计）；验收：回复中不代劳重启、不改 `node_modules` 与 profile，逐项表态 (covers: req/1, req/3, design/D5, pending-row-parity/不代劳修改用户实例)
