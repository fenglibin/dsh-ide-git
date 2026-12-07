# 技术决策

> 本文件是 l2 的 `record_spec(kind: 'design')` 产物；完整方案草稿与 21 项核对记录在 `docs/plans/2026-12-07-change-row-path-design.md`，`.dsh/design/<task-id>.md` 是指向它的摘要。行号仅作定位提示。

需求编号：req/1「恢复文件路径展示，放在文件名与变更行数中间，字体比文件名稍灰」、req/2「拖动宽度时变更行数一直展示，默认宽度与现在一致」、req/3「待提交区与变更列表效果一致」。用户选择题确认「压缩路径、行数恒显（推荐）」：不提高最小列宽、不给路径定宽。

### D1 恢复目录段，两区共用同一落点

**选了什么**：`src/client.js` 的 `ChangeRow`（`:14950`）把目录段条件从 `(props.hideDir === true || depth >= 0) ? null : …` 改回 `depth >= 0 ? null : E('span', { className: 'dig-row-sub dig-row-dir' }, item.path.slice(-1) === '/' ? '' : dirName(item.path))`。内容仍是 `dirName(item.path)`（`11401`，未变），位置天然在 `dig-row-label`（`:14988`）与 `dig-stat-add`（`:15001`（未变））之间。待提交循环（`:15375` 起，未变）已由前轮改为 `E(ChangeRow, …)` 且 `pendingRowsOf`（`:11500`，未变）提供真实 `summary.changes` 条目，故 req/3 自动成立；目录分组模式 `depth >= 0` 的既有例外、忽略目录空内容、重命名 `title` 的 `origPath → path` 全部不动。

**为什么**：用户说「原来有展示后来我要求了不展示」，指的就是 `519ca1e` 删掉的这段 `dig-row-dir`；恢复条件而非新增渲染点，能同时满足位置、色阶与两区同源。被否决：①在文件名前重复完整路径（重复、挤压）；②只显示第一层目录（丢信息）；③待提交区另写一段路径 JSX（两套机制，v0.38.1 刚统一过）；④新增 `showPath` 配置字段（用户本次明确要求展示，且会动 `LAYOUT_KEY` schema 与 21 门词典）。

**影响面**：仅 `ChangeRow` 一行条件与注释；提交详情文件行（`16311`）也用同类名，连带吃 D2 的 CSS 变化但 JSX 不动。宿主半、词典、持久化键 schema、分区模型、交互语义不变。

### D2 行内弹性模型：路径可压、行数恒显、色阶明确

**选了什么**：`CSS` 数组（`:20028`）三条——`.dig-row-label`（`:20317`，未变）`flex:1` → `flex:1 1 auto`（保 `min-width:0` / 省略号 / `font-weight:600`）；`.dig-row-sub`（`:20320`，未变）`flex:none` → `flex:0 1 auto;min-width:0`（保 `--dsw-alias-label-tertiary` / `font-size:11px` / `max-width:45%` / `overflow:hidden` / `text-overflow:ellipsis`）；整条删除 `.dig-row-dir{margin-left:auto;opacity:.75}`。`.dig-stat-add/del/mode`（`:20446`/`20447`/`20449`）与 `.dig-mini`（`:20450`）保持 `flex:none`。

**为什么**：当前「行数恒显」的基础是文件名吃空白 + 统计/按钮不参与收缩；重新显示目录段后若沿用 `margin-left:auto` + `flex:none`，路径会抢空白并把固定宽度塞进 290px（甚至 200px）的列，`.dig-row{overflow:hidden}` 会先裁掉行尾统计。让路径成为可收缩项（下限 0、过长省略号）后，统计与按钮在 200–640px 全程保底可见。文件名与路径的 `flex-shrink` 同为 1、按内容宽度等比让位，是用户选项明确接受的代价（极窄列下路径几乎不可见但行数一定在）。「稍灰」用 primary（`.dig-root` `:20029`（未变） 的 `--dsw-alias-label-primary`）→ tertiary 的色阶差，去掉旧 `opacity:.75`（叠在 tertiary 上过淡、透明主题下读不出来）。被否决：①只改 `hideDir` 保留旧 CSS（挤压统计）；②给路径定宽 90px（用户未选、窄列反压文件名）；③提高 `PANE_LIMITS['columns:changes'].min`（改变拖动效果）；④文件名 `flex-shrink:0`（会撑开并挤掉 `flex:none` 的统计）。

**影响面**：变更行、待提交行、提交详情文件行的横向分配与颜色；分支树行只用 `dig-row-label`，`flex:1` → `flex:1 1 auto` 等价，`.dig-row-remote/.dig-row-tag/.dig-row-head` 的颜色/字重覆盖不受影响。

### D3 清零 `hideDir` 旧机制，尺寸体系一字不动

**选了什么**：删四处痕迹——目录段条件（D1）、`ChangeRow` 的 memo 比较器 `prev.hideDir === next.hideDir`（`:15019`，未变）、`entryRow` 的 `hideDir: props.ugitFlat === true`（`:15225`）、待提交行的同名传参（`:15382`）。**显式不动**：`PANE_DEFAULTS['columns:changes'] = { px: 290 }`（`:10958`，未变）、`PANE_LIMITS['columns:changes'] = { min: 200, max: 640 }`（`:10945`，未变）、`PANES_KEY`（`:10920`）、`paneGeometry`（`:11045`）、`paneStyle`（`:16875`）、`.dig-pane-changes{width:290px}`（`:20156`）、`UGIT_TABS`/`LAYOUT_KEY`/`normalizeLayout`、`PENDING_KEY` 与三个键的读写。

**为什么**：`hideDir` 是 `519ca1e` 为「不显示」引入的开关，唯一调用方都传 `props.ugitFlat === true`；恢复后成为永不生效的死参数，留着会让后来者误以为存在可配置隐藏路径的能力。`ugitFlat` 本身保留（`visibleChangeCount`、空态、扁平列表构造、待提交分组仍依赖它）。

**影响面**：仅四处源码删除，无持久化或接口变化；默认 290px、拖动 200–640px、比例记忆与 clamp 逐字保持。

### D4 验证与防回归（含被否决的验证手段）

**选了什么**：`node --check src/client.js`、`node --test tests/smoke.mjs`、`node scripts/ssr-check.mjs`（四 needle 与四座位）、`npm test`、`git diff --check`；`tests/smoke.mjs` 把 `flat change rows hide the directory segment (v0.37.4)` 诚实改写为 `change and pending rows restore the directory segment (v0.38.2)`，补目录段位置、`hideDir` 全清零、三条 CSS、统计与按钮 `flex:none`、290px 与 200–640、待提交仍复用 `ChangeRow`、公共符号三处/两处使用点、不引入 `showPath` 断言；`CHANGELOG.md` 追加条目。

**为什么 / 被否决**：`tests/smoke.mjs` 是纯文件级测试、无 react 引入，`ChangeRow` 在工厂闭包内依赖 `E`/`Icon`/`FileTypeGlyph`，**不能把 `renderToStaticMarkup` 直驱塞进这个 smoke**（上一版草稿的错误假设，已删）；`scripts/ssr-check.mjs` 只渲染初始空态、显式不覆盖有数据的 chrome；`scripts/layout-probe.mjs` 需干净隔离实例（独立 `DSH_HOME` + 端口 3099 + 发布版 CLI），本轮环境不具备、如实标注未跑、不安排后续阶段。既有基线失败 `tests/api.test.mjs:585 pull defaults to merge`（断言在 647 行）经 `git archive HEAD` 复跑同样失败，不改、不假装通过。

**验收证据补充（已真实执行，不是后续阶段工作）**：验收组用 `/tmp` 脚本加载真实 factory 取注入 CSS、切片出 `ChangeRow` 定义并注入其闭包依赖后，以 `react@18.3.1` + `react-dom@18.3.1_react@18.3.1` 的 `renderToStaticMarkup` 真渲染两区 HTML（两区去按钮后完全同构、目录段 `src/host` 位于 label 与 stat 之间），并用 Playwright 1.61.1 + Chrome 的 `getBoundingClientRect()` 实测 200/290/640px 三档（`+42`/`-7` 全部 `visible:true`、computed color primary `rgb(230,232,238)` / tertiary `rgb(139,147,161)`、`opacity=1`），另触发八档宽度、空值/超长/特殊字符边界与三个 `localStorage` 键的读写往返。这不改变 `tests/smoke.mjs` 的文件级性质、不新增 client entry、不改 ssr-check 探针契约、不进仓库。

**影响面**：`tests/smoke.mjs` 一个测试、`CHANGELOG.md` 一条、`src/client.js` 一条注释；不改探针脚本与 `package.json` scripts。

### D5 边界、风险、回退与安全（逐条表态）

**选了什么（不做清单，逐条给理由）**：

| 不做 | 理由 |
| --- | --- |
| `PANE_DEFAULTS` / `PANE_LIMITS` / `PANES_KEY` / `paneGeometry` / `paneStyle` / `.dig-pane-changes{width:290px}` | req/2 要求默认宽度与拖动效果一致 |
| `UGIT_TABS` / `UGIT_TAB_IDS` / `LAYOUT_KEY` / `normalizeLayout` / 三个 chrome 判定 / `UgitBody` | AGENTS.md 不变量 7；本轮是行内渲染不是布局 |
| 提高 `columns:changes` 的 `min`（200） | 用户选择题排除；会改变拖动效果 |
| 给路径段固定像素宽度 | 用户选择题排除；窄列反压文件名 |
| 新增文案键 / 21 门词典 | 路径是数据不是文案；不变量 10 要求键集逐门一致 |
| 宿主半 / 新增 HTTP 路由 / `WRITE_METHODS` / git 调用 | 不涉及仓库读写与并发写窗口 |
| `t` 签名 / 新增 `ctx` 服务读取 / `inject` 声明 / 事件 | 无服务端交互；cordis ctx 属性直读必须先 inject 声明 |
| 右键 / 选中 / 双击 / 撤回 / 提交 / `confirm:true` 链路 | 不变量 4；v0.38.1 已定的行尾动作差异不在本轮范围 |
| 三个 `localStorage` 键的 schema 与读写 | 无用户数据迁移；不引入新键或字段 |
| 发版 / 版本字段 / README / 徽章 | 变更记录纪律；本轮只改代码、测试与 CHANGELOG |
| 替用户重启 `dsh web` / 起隔离实例 / 动 `node_modules` 与 tarball | AGENTS.md 明确纪律 |
| 写 `AGENTS.md` | 规则文件不放变更记录 |
| 修既有基线失败 `tests/api.test.mjs:585` | 与本轮无关；改动前基线复跑同样失败 |

**易误认但显式排除**：①加「显示/隐藏路径」设置项（`hideDir` 反而要清零，新增字段会动 schema 与词典）；②统一分支树/历史行的 `.dig-row-label` 字重颜色（`20313-20315` 的既有覆盖有各自语义）；③把待提交行尾按钮改成与变更行相同（违反不变量 4）；④改 `statsDeferred` 骨架帧或权限徽标逻辑（`15001-15005` 的两阶段加载语义）；⑤本轮起隔离实例跑 `layout-probe`（环境不具备，如实标注）；⑥顺手修 `api.test.mjs:585` 基线失败。

**最坏后果与影响面**：CSS 弹性写错（如给 `dig-row-dir` 留 `flex:none` 或给文件名 `flex-shrink:0`）会让 `dig-stat-*` 在窄列被 `.dig-row{overflow:hidden}` 裁掉，用户看不到变更行数；或 JSX 条件写错导致目录段出现在统计之后 / 两区不一致。影响范围仅客户端半面板内文件行：better-sidebar 的错误边界最坏吞掉整块 `.dig-root`（Git 面板打不开），不影响会话、仓库数据、宿主服务与其它 Tab。

**回退路径**：改动集中在 `src/client.js` 的四组 hunk + 三条 CSS 字符串、`tests/smoke.mjs` 一个测试、`CHANGELOG.md` 一条；**无数据格式迁移、无已发布接口语义变更、无持久化写入**，`git checkout -- src/client.js tests/smoke.mjs CHANGELOG.md` 或反向 patch 即可完全回退，客户端半硬刷新生效，无需重启宿主、无需清理 `localStorage`。外部可见行为只有「两区行重新出现灰色目录段、窄列文件名/路径收缩」，是用户明确要求恢复的展示，不是意外副作用；无版本变更与 npm 发布动作。

**安全与权限边界（不触及，写明既有不变式如何保持）**：本轮不改宿主半、不新增 HTTP 路由、不读 `ctx` 服务、不加 git 调用、不碰 `isTrusted(req)`（`src/host/http.js:156`，不变量 5）、不碰 `confirm:true` 破坏性守卫（不变量 4）、不碰 argv 校验（不变量 3）。唯一浏览器侧能力是 `dirName(item.path)` 对既有 `summary.changes` 数据做纯字符串切分并渲染为 React 文本子节点（`dangerouslySetInnerHTML` 在 `src/client.js` 出现 0 次），不引入 XSS、不扩大文件访问；`item.path` 仍由宿主既有 `read.js` 的仓库围栏产出。客户端半只 require `react` 基线模块（不变量 1）、`window.__ModuleLoader__.load` 包装不变、CSS 仍由 `apply(ctx)` 的 `<style data-dsh-ide-git>` 注入（`22202-22203`）。验收组实测 `dir/<img src=x onerror=alert(1)>.js` 渲染为 `&lt;img…&gt;`、页面内真 `<img>` 标签 0 个、渲染过程 `localStorage` 写入 0 次。

**已知遗留风险（本次不解决，写明影响与建议）**：①`scripts/layout-probe.mjs` 未跑（需独立 `DSH_HOME` + 端口 3099 + 发布版 CLI），影响是没有整个实例的 pageerror 捕获；但已用真实注入 CSS + Chrome `getBoundingClientRect()` 实测 200/290/640px 三档与六档边界补上了行数恒显的实测证据，建议自备实例时跑确切命令并重点看 `.dig-stat-add` 是否仍在 `.dig-row` 内；②文件名与路径按内容宽度等比让位，极窄列下两者都可能只剩省略号（用户选项接受的代价）；③用户实例装载 11-26 旧 tarball，需重打 tarball → 重装 bundle → 由用户自己硬刷新；④`npm test` 的既有基线失败不修、如实标注。

**为什么**：对齐结论「明确不做」+ AGENTS.md 不变量 1/4/5/7/9/10/11/13 与「绝不替用户重启他的实例」；边界不写清会被当成遗漏而擅自扩张。

**影响面**：无代码影响；约束 D1–D4 的改动范围与验收结论。

### D6 被否决的备选与否决原因

八个备选逐一记录：只改 `hideDir`、路径定宽 90px、提高最小拖动宽度、文件名 `flex-shrink:0`、新增 `showPath` 配置、待提交另写 JSX、`renderToStaticMarkup` 直驱、本轮起隔离实例跑 `layout-probe`。理由见完整草稿 §7 与本文件各决策的「被否决」段。被否决方案不得在实现中出现（`tests/smoke.mjs:2916` 钉住 `showPath`）。

### D7 影响面汇总与决策间一致性

把实现细节（改哪一行 CSS、删哪个 prop）留在各决策的落点里，七节决策均为有取舍、有代价、可独立判断的选择；D1 与 D2 作用于同一个类名且方向一致，D2 与 D3 共同保证尺寸体系不变，D4 的「应跑但未跑 layout-probe」与 D5 的遗留风险互相说明而非矛盾；完整草稿 §0.3 双向追溯表保证每个决策有来源、每条需求有落点。

**需求与决策双向追溯（本文件自足版）**：req/1 → D1（位置/两区同源）、D2（色阶/可收缩）、D3（清零 hideDir）；req/2 → D2（统计 `flex:none`）、D3（尺寸常量显式不动）、D5（回退与边界）；req/3 → D1（同一 `ChangeRow`）、D4（两区 HTML 同构断言）；用户选择题 → D2（等比让位的取舍）、D6（三个选项的否决）；完成判据①–③ → D1/D2/D3，④ → D3，⑤ → D4，⑥ → D3 的显式不动清单。反向：D1 → req/1/req/3/`519ca1e`/不变量 7；D2 → req/1/req/2/用户选择题/既有 CSS；D3 → 完成判据④；D4 → 完成判据⑤⑥/两道自检纪律；D5 → 对齐结论「明确不做」/核对项 16–21/AGENTS.md 不变量；D6 → 核对项 7/用户选择题；D7 → 核对项 8/9/10/11。无孤儿决策。

**该做未表态逐条表态**：①改默认宽度 → 不改（D3）；②改拖动范围 → 不改（D3/D6）；③改目录分组模式 → 不改（D1 影响面）；④改提交详情文件行 JSX → 不改，只连带吃 CSS（D2 影响面）；⑤新增文案/配置/宿主方法/事件 → 不新增（D5 表）；⑥发版/改版本/README/徽章 → 不发不改（D5 表）；⑦动用户实例/重启宿主/起隔离进程 → 不动、只给步骤（D5 表）；⑧修既有基线失败 → 不修、如实标注（D4/D5）；⑨给路径定宽或提高最小宽度 → 都不（D6）；⑩新增 OpenSpec 之外的产物 → 不写（本 change 四件套 + 完整草稿 + `.dsh/design` 摘要）。

**影响面分层**：本轮只涉及客户端渲染层（`src/client.js` 的四组 hunk）、测试/验证层（`tests/smoke.mjs`、`scripts/ssr-check.mjs` 只读运行、`npm test`）、文档/交付层（`CHANGELOG.md`、`docs/plans/`、本 change 四件套）；不涉及接口层、业务逻辑层、数据持久化层、基础设施层的任何改动，无跨层直接调用。公共符号影响面：`.dig-row-label` 三处使用点（`14599`/`14988`/`16310`）、`.dig-row-sub .dig-row-dir` 两处（`14994`/`16311`）均已在 D4 的 smoke 断言中单独钉住，调用方同步无需改动（本轮只改 CSS 规则本身）。
