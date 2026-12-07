# 变更/待提交行路径改为相对当前工程 + 只展示当前工作区的变更

## Why

一个 git 仓库下可能并排多个工程、各在不同子目录；上一轮恢复的目录段按 `dirName(item.path)`（git 仓库根相对）展示会非常长，如 `a/b/test_project1/folder1/a.txt` 显示成 `a/b/test_project1/folder1`。用户要求路径从当前工程算起：`a/b/test_project1/folder1/a.txt` 只显示 `folder1`，工程根文件 `a/b/test_project1/b.txt` 显示 `/` 或空串。实现阶段用户追加：不展示非当前「工作区」所在目录中文件的变更，避免同一个 git 下不同工程的变更混在一起。

## What Changes

- `src/client.js` 新增带成对标记的 `project path core` 三个自足纯函数：`projectPrefixOf(cwd, repoRoot)`（会话 cwd 相对仓库顶层的差值，复用既有「cwd 之外文件沉底」口径并补分隔符边界守卫）、`projectDirOf(path, prefix)`（六步规则裁剪出展示用目录段）、`projectVisibleOf(path, prefix)`（当前工程内判定）。
- `ChangeRow` 加可选 prop `projectPrefix` 与 memo 比较项，目录段改调 `projectDirOf`；`ChangesPanel` 与 `Panel` 各自顶层 `useMemo` 算前缀，两区行、头部计数、flat 列表、依赖数组、refresh 选中键清理与 Ctrl+A 全部接线，两区同源。
- `pending dedup core` 的 `visibleFlatRowsOf`/`visibleChangeCountOf` 接受可选第三参 prefix，与 `projectVisibleOf` 共用同一过滤规则；前缀为空时逐字退回现状。待提交区 `PENDING_KEY` 集合与 pathspec commit 语义不动。
- `tests/smoke.mjs` 新增 v0.38.5 测试（纯函数直驱 + 接线 + 文档契约防漂移），两条既有选中键断言诚实等价改写；`CHANGELOG.md` 追加条目；`README.md`/`README_EN.md` 的「扁平全路径」描述按实现修正。

## Capabilities

- `project-relative-path`（新增）：工程前缀口径、相对路径展示、当前工程内过滤、两区同源、前缀为空退回现状、文档契约一致。

## Impact

仅客户端渲染层 `src/client.js`、测试层 `tests/smoke.mjs`、文档层 `CHANGELOG.md` / 两份 README / `docs/plans/2026-12-07-project-relative-path-design.md`。宿主半、HTTP 路由与错误码、21 门词典（零新文案键）、`PANE_*`/`PANES_KEY`/`LAYOUT_KEY`/`PENDING_KEY` schema 与读写、分区模型与三个 chrome、CSS 弹性/色阶、默认 290px 与 200–640 拖动范围、右键/双击/撤回/`confirm:true` 链路、版本号均不动；不替用户重启 `dsh web`、不动实例 `node_modules`/tarball。完整方案与核对结论见 `docs/plans/2026-12-07-project-relative-path-design.md`。