## ADDED Requirements

### Requirement: 两区文件行恢复目录段展示且位置固定

「变更」与「待提交」区 MUST 由同一个 `ChangeRow` 渲染，扁平行（`depth < 0`）MUST 显示 `dirName(item.path)` 的目录段（`dig-row-sub dig-row-dir`），且该段 MUST 位于 `dig-row-label`（文件名）与 `dig-stat-add/del/mode`（变更行数）之间。目录分组模式（`depth >= 0`）、忽略目录 `path` 以 `/` 结尾、重命名行的 `origPath → path` 悬停标题 MUST 保持既有语义。目录段颜色 MUST 使用 `--dsw-alias-label-tertiary` + `font-size:11px`，比继承 `--dsw-alias-label-primary` 的文件名稍灰；旧的 `.dig-row-dir{margin-left:auto;opacity:.75}` MUST NOT 再出现。`hideDir` 机制（条件、`memo` 比较项、`entryRow` 与待提交行传参）MUST 全部清零，`ugitFlat` 的其它用途 MUST 保留。

#### Scenario: 两区同源展示目录段

- WHEN 一个 `src/host/commit-message.js` 的变更条目分别以 `group:'unstaged'` 与 `group:'pending'` 交给 `ChangeRow` 渲染
- THEN 两行 HTML 都依次出现 `dig-row-label`（`commit-message.js`）、`dig-row-sub dig-row-dir`（`src/host`）、`dig-stat-add`/`dig-stat-del`，且去掉行尾动作按钮后两行 HTML 完全一致
- AND `renderToStaticMarkup` 的真实输出里目录段的位置索引 MUST 介于 label 与 stat 之间

#### Scenario: 旧隐藏机制清零

- WHEN 在 `src/client.js` 中检索 `hideDir`
- THEN 命中数为 0，且 `ChangeRow` 的 `memo` 比较器不再含 `prev.hideDir === next.hideDir`
- AND `depth >= 0` 的目录分组行仍不渲染目录段（`padding-left` 仍按 `26 + depth*12` 生效），`ugitFlat` 仍驱动 `visibleChangeCount` / 空态 / 待提交分组

### Requirement: 窄列行数恒显且尺寸体系不变

`.dig-row-label` MUST 为 `flex:1 1 auto;min-width:0`，`.dig-row-sub` MUST 为 `flex:0 1 auto;min-width:0;max-width:45%` 且保留 `overflow:hidden;text-overflow:ellipsis` 与 tertiary 色；`.dig-stat-add/del/mode` 与 `.dig-mini` MUST 保持 `flex:none`。`PANE_DEFAULTS['columns:changes']` MUST 仍为 `{ px: 290 }`，`PANE_LIMITS['columns:changes']` MUST 仍为 `{ min: 200, max: 640 }`，`.dig-pane-changes{width:290px}`、`PANES_KEY`、`paneGeometry`、`paneStyle`、`UGIT_TABS`、`LAYOUT_KEY`、`normalizeLayout`、`PENDING_KEY` 及其读写 MUST 不变。

#### Scenario: 拖动窄列时行数恒显

- WHEN 把真实注入的 CSS 应用于含长路径与 `+42`/`-7` 统计的行，容器宽度依次取 200 / 290 / 640px 并用 `getBoundingClientRect()` 测量
- THEN 三档下 `+42` 与 `-7` 的 `visible` 均为 `true`、行尾 `dig-mini` 均可见，路径段宽度随容器从 33.7 / 73.5 / 99.4px 收缩或增长
- AND 0/1px 理论零宽档不在 200–640 拖动范围内，`max-width:45%` 防止宽列时路径压没文件名

#### Scenario: 色阶稍灰且默认宽度不变

- WHEN 注入 `--dsw-alias-label-primary:#e6e8ee` 与 `--dsw-alias-label-tertiary:#8b93a1` 后读取 computed style
- THEN 文件名 `color=rgb(230,232,238)`、目录段 `color=rgb(139,147,161)`、`opacity=1`
- AND `paneGeometry('columns', {width:1000,height:800}, normalizePanes(null), {})` 的真实返回里 `effective.changes=290`、`limits.changes.min=200`、`limits.changes.max` 由 clamp 计算，`PANE_DEFAULTS['columns:changes']` 仍为 `{px:290}`

### Requirement: 边界输入与持久化契约不变

本轮 MUST NOT 新增会话事件、工具参数 schema、配置字段、`localStorage` 键或宿主路由；`dangerouslySetInnerHTML` MUST NOT 出现在目录段渲染路径上。既有 `PANES_KEY`（`dsh-ide-git.panes.v1`）/ `LAYOUT_KEY`（`dsh-ide-git.layout.v2`）/ `PENDING_KEY`（`dsh-ide-git.pending.v1`）的 schema 与读写 MUST 保持，旧数据 MUST 能被新代码读取。

#### Scenario: 边界输入与持久化契约不变

- WHEN 用空字符串 `path`、零/负统计、1200 字符超长路径、HTML 特殊字符 `dir/<img src=x onerror=alert(1)>.js`、中文/emoji/空格路径分别渲染扁平行，并在 Chrome 中测量 200/290/640px
- THEN 全部渲染不抛错；特殊字符经 React 文本子节点转义为 `&lt;img`，页面内真 `<img>` 标签数为 0；渲染过程 `localStorage` 写入次数为 0
- AND `writePanes` 写 `{"treeOpen":true,"panes":{"columns:wide":{"changes":0.42}}}` 后 `readPanes` 读回同值；`writePendingMap({"/repo":["a.txt","dir/b.txt"]})` 读回同值；`normalizePanes` 丢弃 `2` / `-1` / `[]` / `null` 等脏数据；`normalizeLayout({hidden:['branches','history']}).hidden` 迁移为 `[]`
