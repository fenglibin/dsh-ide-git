# 实现清单

> 顺序即执行顺序：客户端纯函数层（D1/D5）→ 公共符号与组件层（D2/D5）→ 测试层（D3）→ 验证层（D3）→ 文档与设计层（D4/D5）。被依赖的条目排在前，无循环依赖，照序执行不需回头补前置条件。每条只动一层、可独立判定完成；`(covers:)` 只引用真实存在的 `req/1–4` 与 `design/D1–D5` 及 `project-relative-path` 的 `#### Scenario:` 名称。

## 阶段 1 — 客户端纯函数层（`src/client.js`）

- [x] 【客户端/纯函数层】D1：新增带成对标记的 `project path core`，含 `projectPrefixOf(cwd, repoRoot)`（复用既有沉底口径 + 分隔符边界守卫）与 `projectDirOf(path, prefix)`（六步裁剪规则、自足不调用块外 `dirName`）；验收：直驱 core 得 `projectPrefixOf('/repo/a/b/test_project1','/repo')='a/b/test_project1/'`、`projectDirOf('a/b/test_project1/folder1/a.txt',p)='folder1'`、工程根文件 `''`、`/x/ab` 边界 `''` (covers: req/1, req/2, design/D1, project-relative-path/工程前缀取法与目录段裁剪)
- [x] 【客户端/纯函数层】D5：新增 `projectVisibleOf(path, prefix)`，并让 `visibleFlatRowsOf`/`visibleChangeCountOf` 接受可选第三参共用同一判定；验收：直驱 `pendingCore` 得列表只留 3 条工程内路径、计数 3、无 prefix 为 4、`pendingRowsOf(...,new Set(['other/z.txt']))` 不受影响 (covers: req/4, design/D5, project-relative-path/当前工程内过滤与前缀为空退回现状)

## 阶段 2 — 客户端公共符号与组件层（`src/client.js`）

- [x] 【客户端/公共符号层】D2：给 `ChangeRow` 加可选 prop `projectPrefix`、memo 比较项，目录段改调 `projectDirOf`；验收：`grep -n 'projectDirOf(item.path, props.projectPrefix)'` 与 `grep -n 'prev.projectPrefix === next.projectPrefix'` 两处命中、`node --check src/client.js` 退出 0 (covers: req/1, req/2, req/3, design/D2, project-relative-path/两区同源展示)
- [x] 【客户端/ChangesPanel 层】D2：顶层 `useMemo` 算 `projectPrefix`（在 entryRow 之前），entryRow/待提交循环/计数/flat 列表/`changeItems` 依赖数组全部传同一个值；验收：真实 `renderToStaticMarkup` 两区 HTML 得 `dir="folder1"` / 工程根 `dir=""` / 待提交 `dir="folder1"` (covers: req/1, req/2, req/3, design/D2, project-relative-path/两区同源展示, project-relative-path/工程前缀取法与目录段裁剪)
- [x] 【客户端/Panel 层】D5：顶层同款 `useMemo` 前缀，refresh 选中键清理与 Ctrl+A 都加 `projectVisibleOf`，依赖数组补 `projectPrefix`；验收：两处 `grep -n 'projectVisibleOf(entry.path, projectPrefix)'` 命中、`node --check` 退出 0 (covers: req/4, design/D5, project-relative-path/当前工程内过滤与前缀为空退回现状)

## 阶段 3 — 测试层

- [x] 【测试层】D3：补 v0.38.5 smoke 测试（用户原例/边界/列表计数一致/待提交不受影响/两区同源/尺寸体系/README 文档契约防漂移共 39 条断言），两条既有 D3 选中键断言诚实等价改写，`pendingCoreOf` 助手拼接两个 core；验收：`node --test tests/smoke.mjs` 输出 `pass 97 / fail 0` (covers: req/3, design/D3, project-relative-path/两区同源展示, project-relative-path/文档契约一致)

## 阶段 4 — 验证层

- [x] 【验证层】D3 跑全套自检并如实标注：`node --check` 退出 0、`ssr-check` 四座位 `1017/1017/1017/218 chars - OK`、`npm test` `191 pass / 1 fail`（唯一失败 `tests/api.test.mjs:643` 经 `git archive HEAD` 基线复跑同样失败）、`git diff --check` 无输出；另直驱两个 core 触发空值/超长/特殊字符/边界、宿主 summary 路由 3 用例真跑通过；验收：各命令输出与 `CHANGELOG.md` 记录逐字一致 (covers: design/D3, design/D4, project-relative-path/当前工程内过滤与前缀为空退回现状)

## 阶段 5 — 文档与设计层

- [x] 【文档/交付层】D4：`CHANGELOG.md` 的 `## Unreleased` 追加本轮条目（改动、文档同步、验证结果、基线失败、layout-probe 未跑、实例需重新打包由用户自己硬刷新）；`README.md`/`README_EN.md` 的「扁平全路径」描述按实现改为「相对当前工程的短路径 + 只展示当前工程目录内的变更」；验收：`grep -n '路径相对当前工程' CHANGELOG.md` 命中第 8 行、`grep -n '相对当前工程的短路径' README.md` 与 `grep -n 'short path relative to the current project' README_EN.md` 命中 (covers: design/D4, design/D3, project-relative-path/文档契约一致)
- [x] 【设计层】D5：把追加需求、`record_analysis` 补充与决策 D5 写入 `docs/plans/2026-12-07-project-relative-path-design.md`（§0 表格 req/4、§0.2 反向追溯、D5 节、D4 不做清单与双向追溯修订）；验收：`grep -n '^### D5'` 命中且 `grep -c '^### D'` = 5 (covers: req/4, design/D4, design/D5)
- [x] 【OpenSpec 层】保证 `openspec/changes/update-project-relative-path/` 四件套自洽：`design.md` 三级标题恰为 `### D1`–`### D5`、`tasks.md` 每条 `- [x]` 行尾都带 `(covers:)` 且无无效/重复锚点、`specs/project-relative-path/spec.md` 每条 delta 需求至少一个 `#### Scenario:` 与 SHALL/MUST、`proposal.md` 的 Capabilities 与 spec capability 目录名一致；验收：`openspec validate update-project-relative-path --strict --json` 退出 0 且 `summary.totals.failed` = 0，另用 `grep -c '^- \[x\]'` 与 `grep -c '(covers:'` 两值相等（均为 10）复核 (covers: req/1, req/2, req/3, req/4, design/D3, design/D4)
