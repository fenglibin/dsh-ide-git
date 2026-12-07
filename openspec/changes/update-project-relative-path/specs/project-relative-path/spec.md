## ADDED Requirements

### Requirement: 工程前缀取法与目录段裁剪

`project path core` MUST 提供自足纯函数 `projectPrefixOf(cwd, repoRoot)` 与 `projectDirOf(path, prefix)`：工程根 SHALL 是会话 cwd 相对仓库顶层 `repoRoot` 的差值前缀（复用 `changeItems` 既有「cwd 之外文件沉底」口径），并要求分隔符边界守卫避免 `/x/ab` 误判为 `/x/a` 的子目录；`cwd` 即仓库顶层和无法判定子目录时 MUST 返回空前缀。`projectDirOf` SHALL 按唯一顺序裁剪：非字符串或以 `/` 结尾返回 `''`，空前缀直接返回原目录段，工程根文件返回 `''`，工程内子目录裁掉前缀，工程外路径保持原样不误裁。目录段 MUST 仍在文件名与 `dig-stat-*` 之间，用 `--dsw-alias-label-tertiary` 稍灰呈现。

#### Scenario: 工程前缀取法与目录段裁剪

- WHEN cwd = `/repo/a/b/test_project1`、repoRoot = `/repo`，文件为 `a/b/test_project1/folder1/a.txt`
- THEN `projectPrefixOf` 返回 `a/b/test_project1/`，`projectDirOf` 返回 `folder1`，真实 `renderToStaticMarkup` 的 `dig-row-sub dig-row-dir` 文本为 `folder1`
- AND 工程根文件 `a/b/test_project1/b.txt` 的目录段为空串；`projectPrefixOf('/x/ab','/x/a')` 与 `projectPrefixOf('/repo','/repo')` 均为空串

### Requirement: 两区同源展示

「变更」与「待提交」区 MUST 由同一个 `ChangeRow` 渲染并接收同一个 `projectPrefix`，`memo` 比较器 SHOULD 含 `prev.projectPrefix === next.projectPrefix` 以便切换工程后刷新目录段；`ChangesPanel` 顶层 `useMemo` MUST 在 `entryRow` 之前算出前缀并传给 `entryRow`、待提交循环、头部计数、flat 列表与 `changeItems` 依赖数组。`item.path` 数据、`title` 悬停全路径、状态字母、± 统计、权限徽标、文件类型图标、行尾动作、CSS 弹性/色阶、默认 290px 与 200–640 拖动范围 MUST 不变。

#### Scenario: 两区同源展示

- WHEN 同一条目分别以 `group:'unstaged'` 与 `group:'pending'` 交给 `ChangeRow` 并传入 `projectPrefix='a/b/test_project1/'`
- THEN 两行 HTML 的 `dig-row-sub dig-row-dir` 文本均为 `folder1`，去掉行尾动作按钮后两行同构
- AND `node --test tests/smoke.mjs` 输出 `pass 97 / fail 0`，`'columns:changes': { px: 290 }` 与 `{ min: 200, max: 640 }` 保持

### Requirement: 当前工程内过滤与前缀为空退回现状

`projectVisibleOf(path, prefix)` MUST 在 `prefix` 为空或非字符串时恒为 `true`（逐字退回现状、不隐藏任何文件），否则仅当 `path` 是字符串且 `startsWith(prefix)` 为真。`visibleFlatRowsOf` 与 `visibleChangeCountOf` SHOULD 接受可选第三参 `prefix` 并共用同一判定，使头部「变更 N」与扁平列表一致；空态、refresh 选中键清理与 Ctrl+A MUST 使用同一过滤集合，`Panel` 顶层同款 `useMemo` 提供前缀。待提交区的 `PENDING_KEY` 路径集合与 pathspec commit 语义 MUST 不变，避免出现「看不见但仍被提交」。

#### Scenario: 当前工程内过滤与前缀为空退回现状

- WHEN 五组变更数据同时含 `a/b/test_project1/folder1/a.txt`、`a/b/test_project1/b.txt`、`a/b/test_project1/folder1/sub/c.txt` 与 `other/z.txt`，前缀为 `a/b/test_project1/`
- THEN `visibleFlatRowsOf` 只输出 3 条工程内路径、`visibleChangeCountOf` 返回 3、无前缀时返回 4，且 `pendingRowsOf(..., new Set(['other/z.txt']))` 仍输出 `other/z.txt`
- AND 空值/缺失第三参/超长路径/特殊字符/中文 emoji 空格输入下纯函数不抛错，降级为 `''`、`false` 或原目录段

### Requirement: 文档契约一致

`README.md` 与 `README_EN.md` SHALL 描述「相对当前工程的短路径」与「只展示当前工程目录内的变更」，MUST NOT 继续声称「扁平全路径 / flat full-path rows」；`tests/smoke.mjs` SHOULD 有防漂移断言钉住两份 README 的关键短语。

#### Scenario: 文档契约一致

- WHEN 读取 `README.md:29` 与 `README_EN.md:18`
- THEN 中文含「相对当前工程的短路径」与「只展示当前工程目录内的变更」，英文含 `short path relative to the current project` 与 `only changes inside the current project directory are listed`
- AND `node --test tests/smoke.mjs` 的文档契约断言全部通过
