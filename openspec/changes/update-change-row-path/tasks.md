# 实现清单

> 顺序即执行顺序：客户端渲染层（D1/D3 → D2 → 公共符号影响面）→ 测试/验证层（D4，含边界输入与持久化契约各自独立验证）→ 文档与设计层（D5/D6/D7）。被依赖的条目排在前，无循环依赖，照序执行不需回头补前置条件。每条只动一层、可独立判定完成；`(covers:)` 只引用真实存在的 `req/1–3`、`design/D1–D7` 与 `change-row-path` 的 `#### Scenario:` 名称（五个：两区同源展示目录段 / 旧隐藏机制清零 / 拖动窄列时行数恒显 / 色阶稍灰且默认宽度不变 / 边界输入与持久化契约不变）。

## 阶段 1 — 客户端渲染层（`src/client.js`）

- [x] 【客户端渲染层】D1：把 `ChangeRow` 的目录段条件改回 `depth >= 0 ? null : E('span',{className:'dig-row-sub dig-row-dir'},…dirName(item.path))`，位置在 `dig-row-label` 与 `dig-stat-add` 之间，待提交循环仍 `E(ChangeRow, …)`；验收：`grep -n 'depth >= 0 ? null' src/client.js` 命中、`node --check src/client.js` 退出 0、真实 `renderToStaticMarkup` 渲染两区 HTML 均含 `>src/host<` (covers: req/1, req/3, design/D1, change-row-path/两区同源展示目录段)
- [x] 【客户端渲染层】D3：清零 `hideDir` 四处痕迹（目录段条件、memo 比较器、`entryRow`、待提交行两处传参），`ugitFlat` 其它用途保留；验收：`grep -n hideDir src/client.js` 零命中、`node --check src/client.js` 退出 0 (covers: req/1, req/3, design/D3, change-row-path/旧隐藏机制清零)
- [x] 【客户端渲染层】D2：改三条 CSS（`.dig-row-label{flex:1 1 auto;min-width:0}`、`.dig-row-sub{color:tertiary;font-size:11px;flex:0 1 auto;min-width:0;max-width:45%;overflow:hidden;text-overflow:ellipsis}`、删除 `.dig-row-dir{margin-left:auto;opacity:.75}`），统计与按钮保持 `flex:none`；验收：`node --check src/client.js` 退出 0、注入真实 CSS 到 Chrome 后 200/290/640px 三档 `getBoundingClientRect()` 显示 `+42`/`-7` 均 `visible:true`、`labelColor=rgb(230,232,238)` / `dirColor=rgb(139,147,161)` / `opacity=1` (covers: req/1, req/2, design/D2, change-row-path/拖动窄列时行数恒显, change-row-path/色阶稍灰且默认宽度不变)
- [x] 【客户端渲染层/公共符号】D7 影响面核对：`.dig-row-label` 三处使用点（分支树行 `14599`、变更行 `14988`、提交详情文件行 `16310`）与 `.dig-row-sub .dig-row-dir` 两处（`14994`、`16311`）JSX 不改；`PANE_DEFAULTS['columns:changes']={px:290}`、`PANE_LIMITS` 200–640、`.dig-pane-changes{width:290px}`、`PANES_KEY`、`paneGeometry` 不动；验收：`git diff -U0 -- src/client.js` 不含这些常量行、smoke 断言三处/两处使用点计数通过 (covers: req/2, design/D2, design/D7, change-row-path/色阶稍灰且默认宽度不变)

## 阶段 2 — 测试/验证层

- [x] 【测试层】D4：把 `tests/smoke.mjs` 的 v0.37.4 测试诚实改写为 v0.38.2，补目录段位置 / `hideDir` 清零 / 三条 CSS / 统计与按钮 `flex:none` / 290px 与 200–640 / 待提交复用 `ChangeRow` / 公共符号影响面 / 不引入 `showPath` 断言；验收：`node --test tests/smoke.mjs` 输出 `pass 94 / fail 0` (covers: req/2, req/3, design/D4, change-row-path/两区同源展示目录段, change-row-path/旧隐藏机制清零)
- [x] 【验证层】D4 跑全套自检并如实标注：`node --check src/client.js` 退出 0；`DSH_HOME=<临时目录>` 软链 `react@18.3.1` 与 `react-dom@18.3.1_react@18.3.1` 跑 `node scripts/ssr-check.mjs` 四座位 `1017/1017/1017/218 chars - OK`；`npm test` `187 pass / 1 fail`，唯一失败 `tests/api.test.mjs:585` 经 `git archive HEAD` 基线复跑同样失败；`git diff --check` 无输出；验收：四条命令输出与 `CHANGELOG.md` 记录逐字一致 (covers: design/D4, design/D5, change-row-path/两区同源展示目录段)
- [x] 【验证层/边界输入】真实触发空字符串 `path` / 缺失字段 / 零负统计 / `1e9` 极大统计 / 1200 字符超长路径 / `dir/<img src=x onerror=alert(1)>.js` 特殊字符 / 中文 emoji 空格，并在 Chrome 测 0/1/120/199/200/290/640/641/2000px 九档宽度；验收：全部渲染不抛错、特殊字符转义为 `&lt;img`、页面内真 `<img>` 标签 0 个、渲染过程 `localStorage` 写入 0 次、200–640px 内 `+42`/`-7` 与行尾 `dig-mini` 全部 `visible:true` (covers: req/1, req/2, design/D2, design/D5, change-row-path/拖动窄列时行数恒显, change-row-path/边界输入与持久化契约不变)
- [x] 【验证层/持久化契约】直驱 `normalizePanes` / `normalizeLayout` / `readPanes` / `writePanes` / `readPendingMap` / `writePendingMap` / `paneGeometry` 做写→读→规范化往返；验收：`PANES_KEY` 写 `0.42` 读回 `0.42`、`PENDING_KEY` 写 `{"/repo":["a.txt","dir/b.txt"]}` 读回同值、脏数据 `2`/`-1`/`[]`/`null` 被丢弃、`normalizeLayout({hidden:['branches','history']}).hidden` 迁移为 `[]`、`paneGeometry` 默认 `changes=290` 且 `limits.changes.min=200` (covers: req/2, design/D2, design/D5, change-row-path/色阶稍灰且默认宽度不变, change-row-path/边界输入与持久化契约不变)

## 阶段 3 — 文档与设计层

- [x] 【文档层】D5：`CHANGELOG.md` 的 `## Unreleased` 追加本轮条目，含改动、验证结果、既有基线失败、`layout-probe` 未跑及确切命令、实例 tarball 滞后需用户自己硬刷新；验收：`grep -n '恢复文件路径展示' CHANGELOG.md` 命中第 8 行 (covers: design/D5, design/D7)
- [x] 【设计层】D6：设计文档 D6 节列八个备选及否决原因，实现不引入任何被否决方案；验收：`grep -n '^### D6' docs/plans/2026-12-07-change-row-path-design.md` 命中、D6 表格 8 行否决理由、`grep -n '^### D7'` 命中双向追溯收口 (covers: design/D6, design/D7)
- [x] 【OpenSpec 层】保证 `openspec/changes/update-change-row-path/` 四件套自洽：`design.md` 三级标题恰为 `### D1`–`### D7`、`tasks.md` 恰 11 条且每条带 `(covers:)`、`specs/change-row-path/spec.md` 每条 delta 需求至少一个 `#### Scenario:` 与 SHALL/MUST；验收：`openspec validate update-change-row-path --strict --json` 退出 0 且 `summary.totals.failed` = 0 (covers: req/1, req/2, req/3, design/D4, design/D7, change-row-path/两区同源展示目录段)
