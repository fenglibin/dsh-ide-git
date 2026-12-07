# 技术决策

> 本文件是 l2 的 `record_spec(kind:'design')` 产物；完整方案与核对记录在 `docs/plans/2026-12-07-project-relative-path-design.md`，`.dsh/design/<task-id>.md` 是指向它的摘要。行号仅作定位提示。

需求编号：req/1 路径相对当前工程、req/2 用户原例（`a/b/test_project1/folder1/a.txt` → `folder1`，工程根文件 → 空串或 `/`）、req/3 两区一致且行数恒显/默认宽度不变、req/4 不展示非当前工作区目录中文件的变更。用户选择题两次确认：工程根取「会话 cwd 与 repoRoot 的差值」，过滤范围为「只过滤变更列表 + 同步头部计数」。

### D1 抽 `projectPrefixOf(cwd, repoRoot)` 复用既有沉底口径

**选了什么**：`src/client.js` 的 `project path core`（成对标记，供 `tests/smoke.mjs` 的 `new Function(core + 'return …')` 直驱）新增自足纯函数：`root = repoRoot` 去尾斜杠，非字符串或空 → `''`；`cwd` 非字符串或不是 root 的子目录（要求 `cwd === root` 或 `cwd.slice(root.length).charAt(0) === '/'`）→ `''`；否则 `cwd.slice(root.length)` 去首尾 `/` 后补一个 `/` 返回（如 `a/b/test_project1/`）。另有 `projectDirOf(path, prefix)` 自带 `lastIndexOf('/')` 同口径实现，不调用块外 `dirName`。

**为什么**：仓库里 `ChangesPanel.changeItems` 已有完全同源的 `root`/`cwd`/`prefix` 计算用于「cwd 之外的文件沉底」；抽成纯函数避免两套口径漂移，且能被 smoke 直驱。分隔符边界守卫避免 `repoRoot='/x/a'`、`cwd='/x/ab'` 误判。被否决：①在组件内联再算一遍（不可直驱、重复）；②改宿主 `summary` 返回工程相对路径（污染只读接口、破坏 pathspec/diff/右键，违背不变量 19）。

**影响面**：仅 `src/client.js` 新增 core 块与 `changeItems` 的 prefix 来源；`sortKey`/窗口化/沉底排序/选中键不动。

### D2 `projectDirOf` 裁剪目录段，两区同源传入 `ChangeRow`

**选了什么**：`projectDirOf` 唯一执行顺序六步：`path` 非字符串 → `''`；以 `/` 结尾 → `''`；`dir = lastIndexOf('/')` 取目录段；`prefix === ''` → 直接返回 `dir`；`head = prefix.slice(0,-1)`，`dir === head` → `''`（工程根文件），`dir.startsWith(prefix)` → `dir.slice(prefix.length)`；其余（工程外）返回 `dir` 原样。`ChangeRow` 加可选 prop `projectPrefix`（默认行为零变化）与 memo 比较项，目录段改调 `projectDirOf(item.path, props.projectPrefix)`。

**作用域落点**：`entryRow` 在 `changeItems` 的 `useMemo` 之外且被分组视图复用，待提交循环在 `useMemo` 内；故 `ChangesPanel` 顶层在 `entryRow` 之前用 `useMemo` 算 `projectPrefix`，`entryRow`/待提交循环/计数/flat 列表都传同一个值，`changeItems` 依赖数组补 `projectPrefix`（不变量 12）。

**为什么 / 被否决**：两区共用 `ChangeRow`，一个可选 prop 天然一致；只改展示文本不改 `item.path` 数据。被否决：①两处各写一遍裁剪（两套机制）；②把裁剪后的路径写回 `item.path`（破坏所有消费者）；③新增 `showPath`/工程根配置字段（用户选择题排除，动 schema/词典）。

**影响面**：`title`、状态字母、±统计、权限徽标、文件类型图标、行尾动作、行高、CSS 弹性/色阶、默认 290px 与 200–640 拖动范围全部不变。

### D3 验证与防回归

**选了什么**：`tests/smoke.mjs` 新增 v0.38.5 测试直驱两个 core（用户原例、工程根空串、嵌套/工程外路径、cwd 边界、空值、忽略目录、列表与计数一致、待提交不受影响、两区同源与尺寸体系接线、README/EN 文档契约防漂移）；`pendingCoreOf` 助手把 `project path core` 与 `pending dedup core` 拼接，解决后者依赖前者的 `projectVisibleOf` 的切片直驱问题；两条既有 D3 选中键断言诚实等价改写。执行 `node --check src/client.js`、`node --test tests/smoke.mjs`、`node scripts/ssr-check.mjs`（四 needle/四座位）、`npm test`、`git diff --check`。

**为什么 / 被否决**：`tests/smoke.mjs` 是纯文件级测试，纯函数直驱是本仓惯例；`ssr-check` 只渲染初始空态、显式不覆盖有数据的 chrome；`layout-probe` 需干净隔离实例、本轮环境不具备则如实标注未跑。既有基线失败 `tests/api.test.mjs:643` 经 `git archive HEAD` 复跑同样失败，不改、不假装通过。被否决：把 `renderToStaticMarkup` 塞进 smoke（无 react、组件在工厂闭包内无法切片直驱）。

**影响面**：`tests/smoke.mjs` 一个测试 + 两条等价断言、`CHANGELOG.md` 一条、两份 README 的路径契约描述；不改探针脚本与 `package.json` scripts。

### D4 边界、不做、风险、回退与安全

**逐条表态（不做）**：宿主半/`summary`/HTTP 路由；`item.path` 语义与所有消费者；提交详情文件行的 `dirName(file.path)`；`title` 悬停全路径；新增文案键/21 门词典/配置字段；`PANE_*`/`PANES_KEY`/`paneGeometry`/CSS 弹性与色阶；`UGIT_TABS`/`LAYOUT_KEY`/`PENDING_KEY` schema 与读写；分区模型与三个 chrome；右键/双击/撤回/提交/`confirm:true` 链路（只调整选中键集合与 Ctrl+A 范围）；发版/版本/徽章（README 两份按实现修正路径契约属文档同步，见 D3）；替用户重启/起隔离实例/动 `node_modules`；修既有基线失败；写 `AGENTS.md`。**易误认但排除**：工程根文件显示 `/`（用空串）；把裁剪做成设置项；统一提交详情文件行；本轮起隔离实例跑 `layout-probe`。

**最坏后果与影响面**：前缀算错会让目录段误裁或显示过长 git 路径（`max-width:45%` 与省略号兜住宽度）；memo 比较器漏 `projectPrefix` 会让切换工程后目录段不刷新；过滤规则漏一处会让计数与列表不一致或选中不可见行。影响仅客户端半面板内两区文件行，不影响仓库数据、宿主服务与其它 Tab。**回退**：反向 patch + 客户端半硬刷新即可，无数据迁移、无已发布接口语义变更、无持久化写入。**安全**：不触及认证/授权/沙箱/凭据，不新增路由、不读 `ctx` 服务、不加 git 调用、不碰 `isTrusted(req)`（不变量 5）/`confirm:true`（不变量 4）/argv 校验（不变量 3）；目录段仍是 React 文本子节点（`dangerouslySetInnerHTML` 出现 0 次），不扩大文件访问、不引入 XSS。**遗留风险**：`layout-probe` 未跑（本轮不改 CSS/尺寸体系，由上一轮 Chrome 三档实测与 smoke 断言守住）；用户实例上一次已重装但本轮改动尚未打包，需重打 tarball → 重装 bundle → 由用户自己硬刷新；`npm test` 既有基线失败不修、如实标注。

### D5 只过滤变更列表并同步头部计数（req/4，实现阶段追加）

**选了什么**：`project path core` 内新增自足纯函数 `projectVisibleOf(path, prefix)`：`prefix` 非字符串或空 → `true`（逐字退回现状），否则 `typeof path === 'string' && path.startsWith(prefix)`。`pending dedup core` 的 `visibleFlatRowsOf(groups, pendingPaths, prefix)` 与 `visibleChangeCountOf(groups, pendingPaths, prefix)` 在既有 `pendingIsMarked` 之后追加该判定，两个函数同一参数、同一规则，天然保证列表与计数一致；第三参缺省时不过滤，既有直驱调用零变化。`ChangesPanel` 顶层 `projectPrefix` 作为计数与 flat 列表的第三实参、依赖数组补 `projectPrefix`；空态沿用 `visibleChangeCount`；`Panel` 顶层同款 `useMemo` 提供前缀，refresh 选中键清理 `useEffect` 与 `onChangesKeyDown` 的 Ctrl+A 在 `pendingPaths.has(...) !== true` 之外再要求 `projectVisibleOf(entry.path, projectPrefix)`，依赖数组补 `projectPrefix`。

**为什么**：用户追加需求是「不展示非当前工作区所在目录中文件的变更」；选择题确认「只过滤变更列表 + 同步头部计数」。待提交区是用户主动标记的 `PENDING_KEY` 集合、提交时按这些路径做 pathspec commit，两区都过滤会造成「看不见但仍被提交」的危险，故待提交区行数/路径集合与过滤前一致，`projectDirOf` 的「工程外保持原样」分支仍为它保留。被否决：①两区都过滤；②只过滤展示、计数不动；③改宿主 `summary` 只返回工程内条目。

**影响面**：仅两个既有纯函数的可选第三参 + 六处接线；`item.path` 数据、宿主半、21 门词典、三个 localStorage 键 schema、分区模型、CSS/尺寸体系、右键/双击/撤回/`confirm:true` 链路全部不变。前缀为空时逐字退回现状。