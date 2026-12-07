# 「变更」与「待提交」恢复文件路径展示

## Why

`519ca1e`（v0.37.4）曾按用户当时的要求把扁平「变更」行的目录段用 `hideDir` 去掉、并删掉待提交手写行的目录段，理由是「行 title 悬停有全路径，宽度让给文件名」。现在用户要求**恢复展示**：文件路径放在文件名与变更行数中间，字体比文件名稍灰以便区分；拖动变更列表宽度时保持现在相同的效果（变更行数一直展示），默认宽度与现在一致；「待提交」区与「变更」列表效果一致。

## What Changes

- `src/client.js` 的 `ChangeRow` 目录段条件改回只看 `depth >= 0`（目录分组模式的既有例外保留），内容仍是 `dirName(item.path)`，位置天然在 `dig-row-label` 与 `dig-stat-*` 之间；「待提交」行已复用 `ChangeRow` + `pendingRowsOf` 真实条目，故两区一次生效，无第二套 JSX 或 prop。
- 行内弹性模型：`.dig-row-label` 为 `flex:1 1 auto;min-width:0`，`.dig-row-sub` 为 tertiary 色 / 11px / `flex:0 1 auto;min-width:0` / `max-width:45%` / 省略号，删除 `.dig-row-dir{margin-left:auto;opacity:.75}` 整条；`.dig-stat-*` 与 `.dig-mini` 保持 `flex:none`，行数在 200–640px 全程可见。
- 清零 `hideDir` 四处痕迹（目录段条件、memo 比较器、`entryRow` 与待提交行两处传参）；`ugitFlat` 其它用途保留。
- `tests/smoke.mjs` 把 v0.37.4 测试诚实改写为 v0.38.2 并补位置/清零/CSS/尺寸/两区同源/公共符号影响面/不引入 showPath 断言；`CHANGELOG.md` 的 `## Unreleased` 追加本轮条目。

## Capabilities

- `change-row-path`（新增）：变更与待提交行的目录段位置、灰色色阶、窄列行数恒显、默认宽度与拖动范围不变、旧机制清零、边界与持久化契约不变。

## Impact

仅客户端渲染层 `src/client.js`（4 组 hunk）、测试层 `tests/smoke.mjs`、文档层 `CHANGELOG.md` 与 `docs/plans/2026-12-07-change-row-path-design.md`。宿主半、21 门词典（零新文案键）、`PANE_DEFAULTS` / `PANE_LIMITS` / `PANES_KEY` / `paneGeometry` / `UGIT_TABS` / `LAYOUT_KEY` / `PENDING_KEY` 的 schema 与读写、分区模型与三个 chrome、右键/选中/双击/撤回/提交语义与 `confirm:true`、版本号与 README 均不动；不替用户重启 `dsh web`、不动实例里的 `node_modules` 与 tarball。完整方案与 21 项核对见 `docs/plans/2026-12-07-change-row-path-design.md`。