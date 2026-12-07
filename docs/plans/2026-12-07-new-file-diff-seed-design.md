# 新增文件 diff 空白：seed 组装修复设计（2026-12-07）

本文件是完整方案草稿；`.dsh/design/task-4d2fbbf5-7296-4701-b3ce-1b0dc3c8b874.md` 的 `record_design` 记录是指向它的摘要，冲突时以本文件为准。本任务为 l1，没有 `record_spec(kind:'design')` 写入的 OpenSpec 设计文档（`openspec/changes/` 下现有五个 change 均为历史归档，与本轮无关）。

**行号口径（第 12/13 条核对要求）**：§1.1 的确证表同时给「改前基线行号」与「实现后行号」两列。改前行号是根因分析与设计决策时的依据（`§1.3` 的复现证据基于它），实现后行号是 `src/client.js` 新增 23 行纯函数后逐条 `grep -n` 重确证的当前位置；读者引用时按「实现后」列核对现盘源码，不要拿改前行号去 `sed`。`tests/api.test.mjs` 因新增用例也有同类偏移（pull 用例 585→630、断言 647→692）。

## 0. 需求基线、取舍与双向追溯

### 0.1 原始需求逐条与落点

任务 objective 是一句中文描述，按语义拆成三个可独立判定的编号项：

| 编号 | 内容 | 设计落点 |
|---|---|---|
| req/1 | 点击「变更」列表中**新增加的文件**，变更差异没有展示任何信息 | `### D1` + `### D2`：seed 拿到 `untracked:true`（或 `staged:true`），宿主 `diff()` 返回真实 new-file patch；`### D3` 用 smoke 直驱、api 真仓库用例与 `§3 验收条款` 判定 |
| req/2 | 对**存量修复的文件**，变更差异展示正常（回归基线，不得被修坏） | `### D2` 的 commit seed 绕过与 `Object.assign` 保留原字段、`### D1` 的 `unstaged` 组解析；`### D3` 的 api 用例与既有 `tests/api.test.mjs:269` 断言钉住 |
| req/3 | 修复该问题 | `### D1`/`### D2`/`### D3` 合起来是修复本体；`### D4` 消解分析初稿与 D1 的冲突；`§3 验收条款` 给完成判定 |

### 0.2 对齐后的需求逐条与落点

`.dsh/analysis/task-4d2fbbf5-7296-4701-b3ce-1b0dc3c8b874.md` 的 `[revision 3]` 记了四段结论：

| 编号 | 对齐结论 | 设计落点 |
|---|---|---|
| a/1 | 已复现的根因：`group:'pending'` 被当成 git 状态组，`staged:false,untracked:false`，普通 `git diff` 对新建文件返回空 patch | `§1 现状确证` 逐符号复述链路，`§1.3 改前真实执行证据` 留证；`### D1`/`### D2` 针对该根因 |
| a/2 | 真实证据：`/tmp/dig-pending-repro.mjs` 直驱宿主、React 真渲染 `LineDiff` 均证明宿主与渲染正常 | `§1.3`，并据此把「只改 seed 组装」定为范围（`### D5 明确不做`） |
| a/3 | 修复范围：`diffSeedOf(changes, path)` 放 `pending dedup core` 块，`showDiff` 内覆盖，所有调用点统一受益，`previewDiff` 的强制内联回退继续生效 | `### D1`、`### D2`；其中「找不到时由已跟踪集合判定未跟踪」这一初稿设想与 D1 冲突，见 `### D4 冲突消解` |
| a/4 | 明确不做 + 完成判据四条 | `### D5 明确不做与逐条表态`、`§3 验收条款` |

用户澄清：本轮无选择题，`mark_analysis_done` 的 `clarification_confirmation` 已说明「新增加的文件」的歧义由代码链路自行判定、无需打断用户；见 `### 0.3`。

### 0.3 歧义的采用解释与被排除的解释

| 歧义点 | 采用的解释 | 被排除的解释 | 理由 |
|---|---|---|---|
| 「新增加的文件」指什么 | 包含新建未跟踪（`??`）与已暂存新建（`A `） | 只指未跟踪文件；或只指提交历史里的新增文件 | 两者共同点是「没有工作树相对 index 的修改」，`git diff -- <path>` 都返回空；宿主对前者有 `untracked:true` 的 `--no-index` 分支、对后者有 `staged:true` 的 `--cached` 分支，一个 `diffSeedOf` 同时覆盖。用户说的是「变更列表」，不是提交详情 |
| 「变更列表」指哪个区 | ugit 扁平列表与其底部「待提交」区（两者共用 `ChangeRow` 与同一 `onDiff`） | 只指上方「变更」平铺行 | 用户描述的现象恰好由 `group:'pending'` 触发；修复放 `showDiff` 单点后两区都覆盖，无需限制解释 |
| 「没有展示任何信息」 | `patch === ''` → `diffPaneOf(true)` 返回 null → diff 列显示中性占位 `t('changes.title')` | 面板崩了 / 错误横幅 / 外部 DiffTab 空白 | `§1.3` 的 React 真渲染与宿主直驱已排除渲染层崩溃；`previewDiff` 对 `seed.untracked===true` 的 `return false` 未触发时才走外部通道，改后由 `### D2` 保证触发 |
| 空文件（0 字节）新建算不算「没信息」 | 不算：既有 `--no-index` 只返回 header、无 `@@` hunk，`LineDiff` 显示 `lf.created` note 与空 body，是诚实展示 | 当作本次缺陷一并修 | 真实执行 `git diff --no-index -- /dev/null <empty>` 输出只有 `diff --git`/`new file mode`/`index` 三行；用户描述的是「有内容的新增文件」，空文件属既有边界，见 `### D6` 遗留风险 R3 |

### 0.4 反向追溯表

决策 → 需求 / 已知约束：

| 决策 | 来源 |
|---|---|
| `### D1` 用真实状态组解析 diff seed | req/1、a/1、a/3；已知约束「`summary.changes` 是唯一权威状态源」（`src/host/read.js:75-82`）、「`pending` 不是 git 状态组」（`src/client.js:18423`，改前 `:18394`） |
| `### D2` 在 `showDiff` 单点覆盖 | req/1、req/2、a/3；已知约束「`previewDiff` 先于 `openDiff` 执行」（`src/client.js:17602`）、「不变量 12：hooks 依赖数组在渲染期求值」 |
| `### D3` 验证与防回归 | a/4 完成判据；仓库既有约定「纯函数切片直驱」（`tests/smoke.mjs:3117/3174`）、「api 集成用真仓库 + `call()`」（`tests/api.test.mjs:23-41`） |
| `### D4` 冲突消解 | 第 9/14 条核对要求；能力缺口「客户端没有已跟踪集合」（`§1.2`） |

需求 → 决策：req/1 → D1+D2+D3+D4；req/2 → D1（unstaged 组）+ D2（commit seed 绕过）+ D3（回归断言）；req/3 → D1+D2+D3+D4；a/1 → §1 + D4；a/2 → D5；a/3 → D1+D2+D4；a/4 → D3+D5+§3。无无来源的决策，无未承接的需求。

### 0.5 落点清单（可据以实现）

| 文件 | 符号 / 位置 | 行为变化 |
|---|---|---|
| `src/client.js` | `/* ---- pending dedup core ... ---- */`（11462–11538）块内新增 `function diffSeedOf(changes, path)`（11522–11537） | 新增纯函数；不改块内既有四个函数与两个标记符 |
| `src/client.js` | `const showDiff = useCallback((seed) => { ... }, [previewDiff, openDiff, summary])`（17624–17645） | 函数体首部新增 `resolved` 计算（17628），后续全部用 `resolved` 替代 `seed` 读取；依赖数组补 `summary` |
| `tests/smoke.mjs` | 新增 `test('新增文件 diff seed 从真实状态组还原…（v0.38.3）')`（3362）；既有 421/423/429/2357 四条 seed 文本断言诚实改写为 `resolved` 等价断言 | 切片直驱 `diffSeedOf` + 正则钉接线 |
| `tests/api.test.mjs` | 新增 `test('diff seed pairs new files with the right patch channel (v0.38.3)')`（298） | 真仓库三种 seed 的 patch 配对断言 |
| `CHANGELOG.md` | `## Unreleased` 下倒序新增一条 | 记录根因、修复与验证 |
| `.dsh/design/...md`、`docs/plans/2026-12-07-new-file-diff-seed-design.md` | 本文件 | 方案草稿与摘要 |

**其余文件零改动**：`src/host/*`、`package.json`、`dsh.plugin.json`、`cordis.patch.yml`、两份 README、`scripts/*`、`openspec/changes/*`、21 门词典、`locale/`。

### 0.6 改动前后行为对照

| 场景 | 改前 seed | 改前 patch | 改后 seed | 改后 patch |
|---|---|---|---|---|
| 点「变更 / 待提交」里新建未跟踪文件 | `{path, staged:false, untracked:false}` | `""`（空白） | `{path, staged:false, untracked:true}` | `--no-index /dev/null <file>` 的 new-file patch |
| 点已暂存新建文件（行在待提交区） | 同上 | `""` | `{path, staged:true, untracked:false}` | `git diff --cached -- <path>` 的 new-file patch |
| 点已暂存新建文件（行在「变更」平铺区，`group==='staged'` 已正确） | `{path, staged:true, untracked:false}` | `git diff --cached` 的 new-file patch（本来就正常） | 同上 | 不变 |
| 点存量修复文件 | 同上 | 工作树 diff（正常） | 同上（`unstaged` 组解析结果仍 two-false） | 不变 |
| 点提交详情右键菜单的 diff 项 | `{hash, subject, path}`（经 `showDiff`） | `git show -m --first-parent` | 不变（绕过 `diffSeedOf`） | 不变 |
| 点提交详情文件列表（直接 `openDiff`，不经 `showDiff`） | `{hash, path}` | `git show -m --first-parent` | 不变 | 不变 |

## 1. 现状确证（逐个符号，不凭记忆）

### 1.1 符号与所属模块确证表

| 设计引用 | 改前基线行号 | 实现后行号 | 确证命令 |
|---|---|---|---|
| `pending dedup core` 块与结束标记 | `src/client.js:11462` / `:11515` | `:11462` / `:11538`（块内 +23 行） | `grep -n 'pending dedup core' src/client.js tests/smoke.mjs` |
| `visibleFlatRowsOf` / `pendingRowsOf` / `pendingIsMarked` / `visibleChangeCountOf` | `:11470` / `:11500` / `:11465` / `:11483` | 同左（都在新增函数之前） | `grep -n 'function pendingRowsOf\|function visibleFlatRowsOf' src/client.js` |
| `diffSeedOf(changes, path)`（本轮新增） | 不存在 | `src/client.js:11522–11537` | `grep -n 'function diffSeedOf' src/client.js` |
| `ChangeRow` 被待提交行复用、`group:'pending'` | `:14950`（定义）、`:15379`/`:15380` | `:14973`、`:15402`/`:15403` | `grep -n 'const ChangeRow\|item: row.item, group:' src/client.js` |
| `handleRowClick` → `props.onDiff(item, group)` | `:15089`、`:15129`（`group !== 'ignored'` 守卫） | `:15112`、`:15152` | `grep -n 'const handleRowClick\|group !== .ignored' src/client.js` |
| Panel 的 `onDiff` 组装 | `src/client.js:19240` | `:19269` | `grep -n "onDiff: (item, group)" src/client.js` |
| 目录树 `onFile` 组装 | `src/client.js:19540` | `:19569` | `grep -n "onFile: (item, group)" src/client.js` |
| 右键菜单 diff 项组装、`pending` 分支无 diff 项 | `:18404` / `:18394` | `:18433` / `:18423` | `grep -n "id: 'diff'\|group === 'pending'" src/client.js` |
| `showWorkingDiff` 的 order 数组（已自带正确 staged/untracked） | `:18993`–`:19006` | `:19022`–`:19035`（数组 `:19025`、调用 `:19032`） | `sed -n '19022,19035p' src/client.js` |
| `showDiff` / `previewDiff` / `openDiff` 声明顺序 | `:17601` / `:17530` / `:17498` | `:17624` / `:17553` / `:17521` | `grep -n 'const showDiff = useCallback\|const previewDiff = useCallback\|const openDiff = useCallback' src/client.js` |
| `if (seed.untracked === true) return false` | `:17536`，在 `previewDiff` 体内、先于 `diffPlacementOf()`（`:17541`） | `:17559`，先于 `diffPlacementOf()`（`:17564`） | `grep -n 'if (seed.untracked === true) return false\|const placement = diffPlacementOf' src/client.js` |
| `showDiff` 的 `previewDiff(seed)` 首行、`openDiff` 尾部调用、依赖数组 | `:17602` / `:17611`、`:17615` / `:17616` | 改为 `previewDiff(resolved)`（`:17631`）/ `:17640`、`:17644` / `:17645` | `sed -n '17624,17645p' src/client.js` |
| `summary` state 声明先于 `showDiff` | `src/client.js:16505`（另一处 `:21330` 属 native preview 座位，不参与） | `:16528`（另一处 `:21359`） | `grep -n 'const \[summary, setSummary\] = useState' src/client.js` |
| `patch` / `patchLoading` / `splitTab` / `diffSeq` / `diffLast` | `:16570` / `:16597` / `:16598` 等 | `:16593`/`:16594`/`:16598` / `:16620` / `:16621` | `grep -n 'const \[patch, setPatch\]\|const diffSeq = useRef' src/client.js` |
| `diffPaneOf(true)` → `fillDiff`，无 patch 时中性占位 | `:18929` / `:19503` / `:19549-19551` | `:18958` / `:19532` / `:19578-19580` | `grep -n 'const fillDiff = diffPaneOf\|const diffPaneOf =' src/client.js` |
| 渲染层 `DiffBody` / `parseHunks` / `splitPatchFiles` / `LineDiff` | `:12097` / `:12126` / `:12212` / `:12514` | `:12120` / `:12149` / `:12235` / `:12537` | `grep -n 'function DiffBody\|function parseHunks\|function splitPatchFiles\|function LineDiff' src/client.js` |
| 宿主 `diff(payload)` 与 `payload.untracked === true` 分支 | `src/host/read.js:278` / `:286`；`--no-index` argv `:297`；普通分支 `:318-331` | 同左（宿主半零改动） | `grep -n 'async function diff(payload)\|payload.untracked === true' src/host/read.js` |
| `requireRelativePath` / `repoRootOf` / `MAX_DIFF_CHARS` / `runGit` | `src/host/core.js:90` / `src/host/git.js:196` / `:64` / `:99` | 同左（宿主半零改动） | `grep -rn 'function requireRelativePath\|MAX_DIFF_CHARS =\|function repoRootOf\|function runGit' src/host` |
| `isTrusted` / `ROUTE_PREFIX` / `WRITE_METHODS.has` | `src/host/http.js:156` / `:30` / `:228` | 同左 | `grep -n 'function isTrusted\|ROUTE_PREFIX\|WRITE_METHODS.has' src/host/http.js` |
| `summary()` 返回 `changes` 五组 | `src/host/read.js:75-82` | 同左 | `sed -n '75,82p' src/host/read.js` |
| `previewDiff` 外部门：`props.openDiffExternal`、`betterSidebar.openTab`、`sidebarRight.openTab(NATIVE_PREVIEW_KIND)` | `:17558` / `:17570-17574` / `:17592`；`NATIVE_PREVIEW_KIND` 在 `:20802` | `:17581` / `:17593-17597` / `:17615`；常量 `:20831` | `grep -n 'props.openDiffExternal\|betterSidebar.openTab\|sidebarRight.openTab\|const NATIVE_PREVIEW_KIND' src/client.js` |
| 四个持久化键 | `src/client.js:10920`（`PANES_KEY`）、`:11143`（`LAYOUT_KEY`）、`:11147`（`PENDING_KEY`）、`:12341`（`LINEDIFF_KEY`） | `:10920`/`:11143`/`:11147` 同左，`LINEDIFF_KEY` → `:12364` | `grep -n "const PENDING_KEY\|const LAYOUT_KEY\|const PANES_KEY\|const LINEDIFF_KEY" src/client.js` |
| smoke 已有切片该块、v0.37.1 的未跟踪断言 | `tests/smoke.mjs:3117` / `:3174` / `:2815` | 再加本轮新增用例的切片 `:3367`；断言 `:2815` 不变 | `grep -n "client.indexOf('/\* ---- pending dedup core')\|if (seed.untracked === true) return false" tests/smoke.mjs` |
| api 已有 untracked patch 用例、`call()` 驱动、既有基线失败 | `tests/api.test.mjs:277` / `:23-41` / `:585`、`:647` | `:277`/`:23-41` 不变；pull 用例 `:630`、断言 `:692`（因本轮新增用例 `:298` 偏移 45 行） | `grep -n "diff renders untracked files\|pull defaults to merge\|pull-diverged\|diff seed pairs new files" tests/api.test.mjs` |
| `scripts/ssr-check.mjs` / `scripts/layout-probe.mjs` / `CHANGELOG.md` | 文件存在 | 同左 | `ls -l scripts/ssr-check.mjs scripts/layout-probe.mjs CHANGELOG.md` |

**名字对但所属模块容易弄错的两处，已特别确证**：`summary` 在 `src/client.js:16528`（改前 `:16505`）是 Panel state（本改动引用的那个），`:21359` 是 native preview 座位的同名 state，不参与；`requireRelativePath` 在 `src/host/core.js`，`repoRootOf` 在 `src/host/git.js`，都不是 `read.js` 的本地函数（`read.js:5`/`:9` 只是 import）。另有两处同名符号易混：`showWorkingDiff` 的 `order` 数组在 `src/client.js:19025`（不是 `:10646`/`:10686` 的其它 `order`），`onSelectFile`/`onOpenFile` 在 `:18846`/`:18847`（提交详情文件列表，直接 `openDiff`）。

### 1.2 能力缺口与绕开方式（不安排后续阶段工作）

| 设计里的假设 | 仓库实际 | 缺什么 / 如何绕开 |
|---|---|---|
| 客户端有「已跟踪文件集合」可判定兜底路径是否未跟踪 | 没有：客户端只有 `summary.changes` 的五个变更组，没有 `git ls-files` 数据 | 分析初稿 a/3 的这一设想不可行，按 `### D4` 否决；改由 D1 的真实组优先命中（`untracked` 组里的新文件路径一定在 `changes.untracked`），找不到时退化 two-false，不需要补新能力 |
| `scripts/ssr-check.mjs` 能验证「点开新增文件后 diff 列有内容」 | 不能：脚本自注（`scripts/ssr-check.mjs:77-84`）显式不覆盖「要有数据才出现的 chrome」，服务端渲染不跑 effects，面板停在初始态 | 绕开：`§1.3` 已用 `react@18.3.1` 的 `renderToStaticMarkup` 直驱 `LineDiff` 拿到含 `hello`/`world` 的真实 HTML，配合 `### D3` 的纯函数直驱与真仓库 api 用例覆盖渲染层；`layout-probe` 未跑如实列为 R1 |
| `summary` 能进 `useCallback` 依赖数组 | 能：`:16528` 先于 `:17624` 声明（改前 `:16505`/`:17601`） | 满足不变量 12，无需额外声明或提升 |
| `tests/smoke.mjs` 能执行 `pending dedup core` 块内的新函数 | 能：标记符存在，已有 `:3117`/`:3174` 两处 `new Function(core + 'return {...}')()` 用法，本轮新增 `:3367` 第三处 | 沿用同一范式，不改测试框架 |
| 宿主 `diff()` 对 `untracked:true` 会读真实文件内容 | 会：`src/host/read.js:297` 的 `--no-index /dev/null <headerPath>`，且 `runGit` 的 exit 1 视为数据（`:298`） | 无需补宿主能力 |

### 1.3 改前真实执行证据

1. `/tmp/dig-pending-repro.mjs`：`pendingRowsOf` 真实返回值构造待提交行 → 按现有 `onDiff` 的 seed 组装直驱宿主 `diff()`。`added.txt`（新建）seed `{path:'added.txt', staged:false, untracked:false}` → `patch=""`；`tracked.txt`（存量修复）→ `patch` 含 `+fixed`。逐字复现「新增空白、存量正常」。
2. 真实 `--no-index` patch 驱动客户端 `splitPatchFiles` / `parseHunks`：1 个 hunk、`+hello`/`+world`、adds=2、created=true；再用 `react@18.3.1` 的 `renderToStaticMarkup` 真渲染 `LineDiff`，HTML 含 `hello`/`world`。宿主与渲染层均正常，缺陷唯一落在 seed 组装。
3. 直驱 `diff()` 四种 seed（真仓库已暂存新建文件）：`{path:'new.txt'}` → `""`；`{staged:true}`、`{staged:true,untracked:true}`、`{untracked:true}` → 均返回 `new file mode` 的真实 new-file patch。即 seed 带对组信息，宿主已有完备能力。
4. 边界实测：`git diff --no-index -- /dev/null <0 字节文件>` 只输出三行 header、无 `@@` hunk（`§0.3` 的空文件取舍依据）。

## 2. 决策

### D1 用真实状态组解析 diff seed

**选了什么**：在 `src/client.js` 的 `pending dedup core` 块（改前 `11462–11515`，实现后 `11462–11538`）新增模块级纯函数 `diffSeedOf(changes, path)`（实现后 `:11522–11537`），返回 `{ path, staged, untracked }`。按 `conflicted → staged → unstaged → untracked` 顺序遍历 `changes` 的四个组，取第一个 `entry.path === path` 的组，令 `staged = (组 === 'staged')`、`untracked = (组 === 'untracked')`；`conflicted` / `unstaged` 均为 two-false。`ignored` 组不参与（`src/client.js:15152`（改前 `:15129`）的 `group !== 'ignored'` 守卫已保证忽略行不会调 `onDiff`）。坏输入（`changes` 为 null / 非对象 / 缺组 / 组非数组 / 条目非对象 / `path` 非字符串）与「路径不在任何组」一律返回 `{ path, staged:false, untracked:false }`，即退化为改前行为，绝不抛错。

**为什么**：`group` 在 ugit 扁平 / 待提交视图里只是「行所在区域」标签（`pending` 由 `src/client.js:15403`（改前 `:15380`）写入），不再是 git 状态；真实 `summary.changes` 来自宿主 `summary()`（`src/host/read.js:75-82`，由 `git status --porcelain=v1 -z` 分类），是不受区域影响的权威来源。取自已有数据，不新增请求、不新增状态、不改宿主契约，且五组顺序与 `visibleFlatRowsOf` / `pendingRowsOf` 的既有分组顺序一致，读者不需要第二套心智模型。

**为什么放 `pending dedup core` 块**：`tests/smoke.mjs:3117/3174` 已有两处按标记符切片该块并 `new Function` 直驱的范式（本轮新增用例在 `:3367`）；纯函数与 `visibleFlatRowsOf` / `pendingRowsOf` 同源（都在 `window.__ModuleLoader__.load` 工厂内、模块级、不 require 任何模块），放这里不违反不变量 1、不需要第二个 client entry、不新增构建。

**影响面**：仅 `src/client.js` 一个块新增一个符号；块内既有四个函数与两个标记符不动；`src/host/*` 零改动；无新增配置字段、事件类型或持久化键（`§1.1` 已确证四个键）。`showDiff` 的消费见 `### D2`。

**被否决的备选**：
- 在 `onDiff` / `onFile` / 右键菜单等调用点特判 `group === 'pending'` → 只修待提交区，其它调用点仍有同类风险，且每个调用点重复一遍规则；
- 由 `pendingRowsOf` 给行附带原始 group → 要改 `ChangeRow` 的 props、`pending:path` 键格式（既有 probe 契约）与 memo 比较器，破坏面更大；
- 宿主 `diff()` 在空 patch 时自动 `--no-index` → 违反「只读方法不得猜测文件是否未跟踪」的分层，无法区分「真的空 patch」与「新建文件」，还可能对已跟踪二进制 / 权限变更误判；
- 客户端先 `request('repos')` / 新增方法拿已跟踪集合 → `§1.2` 已确证无此能力且不需要。

### D2 在 showDiff 单点覆盖，commit seed 不受影响

**选了什么**：`const showDiff = useCallback((seed) => { ... }, [previewDiff, openDiff, summary])`（`src/client.js:17624–17645`，改前为 `:17601–17616`）函数体首部计算

```js
const resolved = seed.hash === undefined || seed.hash === null
  ? Object.assign({}, seed, diffSeedOf(summary === null ? null : summary.changes, seed.path))
  : seed
```

后续 `previewDiff(resolved)`、`setSelectedPath(resolved.path)`、`setDiffPath(resolved.path)`、`setDiffContext({ kind:'worktree', staged: resolved.staged === true, untracked: resolved.untracked === true })`、`void openDiff({ path: resolved.path, staged: ..., untracked: ... })` 全部改读 `resolved`；commit 分支（`resolved.hash` 非空）保持 `setDiffContext({ kind:'commit', ... })` 与 `void openDiff({ hash: ..., path: ... })` 原样。依赖数组补 `summary` → `[previewDiff, openDiff, summary]`。

**为什么**：所有工作树 diff 入口（变更行 `:19269`、待提交行经 `handleRowClick`、目录树 `:19569`、右键菜单 `:18433`、`showWorkingDiff` `:19032`、提交详情右键菜单的 diff 项 `:18454-18463`）都汇流到 `showDiff`，一处修好即全链路一致；提交详情**文件列表**的 `onSelectFile` / `onOpenFile`（`:18846`/`:18847`）直接调 `openDiff({hash, path})`、不经 `showDiff`，本轮不改（见 `§3.3`）。`Object.assign` 保留 `resolved` 的其它字段（`path` / `subject` / `hash`），不破坏 `previewDiff` 的 `hash`/`subject` 读取与 `openDiff` 的 key 计算（`JSON.stringify([base, seed])`，`:17522`）。用 `hash` 是否存在区分 commit / 工作树 seed，与 `showDiff` 既有的 `if (resolved.hash !== undefined && resolved.hash !== null)` 分支判据完全一致，不引入第二套判据。`summary` 在 `:16528` 先声明，补进依赖数组不违反不变量 12。以上行号均为实现后位置，改前对应见 `§1.1`。

**影响面**：
- `previewDiff` 的 `if (seed.untracked === true) return false`（`:17559`）现在对新建文件生效 → 强制走内联 `--no-index` 通道，不再被 `diffPlacementOf()` 三向放置（`:17564`）交给 better-sidebar 的 `openTab`（`:17593-17597`）或原生预览座位（`:17615`）；外部通道对存量文件行为不变。
- `setDiffContext` 与 `openDiff` 拿到正确组信息 → `request('diff', Object.assign({}, base, seed))`（`:17531`）命中宿主 `payload.untracked === true` 分支或 `--cached` 分支。
- `openDiffInSidebar` 的第二视图（`:17652`）读 `diffContext`，因此也跟随真实组；`diffTargetOf` 的 `untracked` 字段与 `previewStore` seed 随之正确，不改其实现。
- `setSplitTab('diff')`（compact chrome）、`diffSeq` 单飞与 `diffLast` 400ms 去重窗口（`:16620/16621`）、`diffPaneOf(true)` 的 `fillDiff` 渲染条件（`:18958/19532`）全部不变。

**被否决的备选**：
- 在 `openDiff` 内部按路径查组 → `previewDiff` 先于 `openDiff` 执行（实现后 `:17631` 对 `:17640/17644`，改前 `:17602` 对 `:17611/17615`），会先把新建文件交给外部 DiffTab（它用普通 git diff 拉不到内容），正是 `tests/smoke.mjs:2815` 与 v0.37.1 修过的老问题；必须在 `showDiff` 入口就定好 seed；
- 改 `diffPlacementOf()` 或 `previewDiff` 的三向策略 → 会把「位置偏好」和「文件状态」两个正交问题混在一起，且 `config.js` 的 `diffPlacement` 行 Config 语义要改；
- 让宿主 `diff()` 忽略 `untracked` 字段自行判断 → 同 D1 被否决的第三条，破坏分层。

### D3 验证与防回归

**选了什么**：三层各钉一段链路。

1. `tests/smoke.mjs` 新增一个 `test(...)`（`:3362`），沿用 `:3117/3174` 的切片范式（本轮切片在 `:3367`）直驱 `diffSeedOf` 拿真实返回值：四组命中顺序、同路径重复出现在多组时取第一组、`changes` 为 null / `{}` / 缺组 / 组非数组 / 条目非对象、路径不存在、`path` 非字符串、特殊字符路径（空格 / 中文 / 换行，与 `:3154` 的既有边界同款）；再用正则钉住 `showDiff` 的接线（`Object.assign` / `diffSeedOf(summary…)` / 依赖数组含 `summary`）、`previewDiff` 的 `if (seed.untracked === true) return false` 仍在（`:2815` 已有等价断言，不重复）。
2. `tests/api.test.mjs` 新增真仓库集成用例（`:298`，紧邻 `:277` 的既有 untracked patch 用例）：在 `before()` 的共享 `repo` 之外用独立 `mkdtempSync` 建仓库，构造「新建未跟踪」「新建已暂存」「存量修改」三种文件，断言 `call('diff', …)` 对 `untracked:true` / `staged:true` 返回 `new file mode` 与 `+` 内容行、对普通 seed 分别返回 `""` / 工作树 `+` 行，并断言 patch header 不含仓库绝对路径（`:289` 的既有口径）。
3. 全量验证：`node --check src/client.js`、`node --test tests/smoke.mjs`、`node scripts/ssr-check.mjs`、`npm test`、`git diff --check`；`CHANGELOG.md` 的 `## Unreleased` 倒序记录根因、修复与验证。

**为什么**：纯函数直驱钉住「按真实组解析」的规则本身（比正则看代码强），正则钉住唯一接线点（防未来把 `Object.assign` 挪走），api 用例钉住「seed → 宿主 diff → patch」配对；三层合起来覆盖完整链路。选用既有 `call()` / 切片范式而非新框架，遵守仓库 `tests/smoke.mjs` 的文件级冒烟定位与不变量 1（无构建、无浏览器）。

**影响面**：仅两个测试文件各新增一个用例 + CHANGELOG 一条；`tests/smoke.mjs` 的 `:421`/`:423`/`:429`/`:2357` 四条引用 `seed.*` 的既有正则断言按「诚实改写为等价断言」的既有惯例改成 `resolved.*`（不静默回退覆盖），其余 94 条断言保持通过；`npm test` 的已知基线 `tests/api.test.mjs:692 pull-diverged`（用例起 `:630`，改前 `:647`/`:585`；git 2.56.1 的 `git pull --ff-only` 文案变化，`git-failed` vs `pull-diverged`）与本次纯客户端改动无关，如实标注、不修。

**被否决的备选**：
- 只加 smoke 正则、不直驱纯函数 → 能钉住接线但钉不住规则本身，边界输入（坏 `changes`、重复路径）会漏；
- 用 `scripts/layout-probe.mjs` 真机探针代替 api 用例 → 需干净隔离实例（独立 `DSH_HOME` + 3099 + 发布版 CLI），本轮环境不具备（`§1.2`、R1），不能把未跑的验证写成已跑；
- 改 `scripts/ssr-check.mjs` 的四 needle 或让它覆盖有数据态 → 脚本设计上不跑 effects（`77-84` 行注释），强行改会违反其定位，且 `AGENTS.md` 明确它「显式不覆盖」这些 chrome。

### D4 冲突消解：分析初稿的「已跟踪集合」设想以 D1 为准

**选了什么**：`.dsh/analysis/...md` 的 a/3 写「找不到（忽略/陈旧行/兜底条目）时由 `item.index === '?' || item.worktree === '?'` 或路径不在已跟踪集合判定未跟踪」；`### D1` 写「坏输入/找不到退化为改前的 two-false」。二者冲突，本设计**以 D1 的 two-false 退化为准**，并把 a/3 的设想作为被否决备选记录在 D1。

**为什么**：`§1.2` 已确证客户端没有「已跟踪集合」这个能力（无 `git ls-files` 数据、无对应宿主方法），该设想不可实现；而 `item.index === '?'` 判据在 `pendingRowsOf` 的最小 `{ path }` 兜底条目上根本没有这两个字段（`tests/smoke.mjs:3207-3210` 的既有断言钉住兜底形状，实现后仍在同位置），补判据等于给边界条目编造状态。D1 的真实组优先命中已经保证「用户能看到的新文件」一定在 `changes.untracked` 或 `changes.staged` 里；找不到的路径本就是忽略 / 陈旧 / 手填标记，显示不了 diff 是诚实结果，退化为改前行为不会比现状更差。

**影响面**：只在设计文档层面消解歧义，实现按 D1；分析记录 `[revision 3]` 作为历史结论保留，不回写、不改 revision。若后续真需要给陈旧路径也显示 diff，应先补宿主只读能力并单独开任务，不属本轮。

## 3. 边界、逐条表态与验收

### 3.1 明确不做（逐条理由）

| 不做的事 | 理由 |
|---|---|
| 宿主半（`src/host/*`）与 `diff()` 的 `--no-index` / `--cached` 分支 | `§1.3` 已证明宿主能力完备，缺陷在客户端 seed；改宿主会扩大破坏面 |
| 方法表（`src/host/http.js` 的 `METHODS`）、`WRITE_METHODS`、写队列、撤回栈、`confirm:true` | 本轮是只读展示链路，不新增/不修改写方法 |
| 信任围栏 `isTrusted` / `ROUTE_PREFIX` / POST 检查 | 无新路由 |
| `PENDING_KEY` / `LAYOUT_KEY` / `PANES_KEY` / `LINEDIFF_KEY` schema | 无新设置项，不需要迁移 |
| 21 门词典（`ZH` / `EN` / `LOCALES`）与 `locale/` | 零新文案键，不变量 10 的键集断言不受影响 |
| `LineDiff` / `DiffBody` / `splitPatchFiles` / `parseHunks` / CSS | `§1.3` 已真渲染验证正常 |
| `previewDiff` 的三向放置策略、`diffPlacementOf()`、`config.js` 的 `diffPlacement` | 只让它既有的未跟踪回退恢复生效，不改策略本身 |
| 注册、ugit 分区模型、`chrome` 判定、`fillDiff` / `diffPaneOf` 签名与兼容类名 | 不变量 6/7 的契约保持，探针与 `ssr-check` 四 needle 不变 |
| 版本号、`package.json` / `dsh.plugin.json` / 两份 README / `openspec/changes/*` | 本轮不是发版；l1 无 OpenSpec 四件套义务 |
| 替用户重启 `dsh web`、改实例里的 `node_modules` / tarball | `AGENTS.md` 明令；只提示用户自行硬刷新 |

### 3.2 容易被认为是本次范围、实际不做的事（显式排除）

- 给「待提交」行右键菜单补 diff 项（`:18423` 的 `group === 'pending'` 分支只有移出 / 复制）：该分支不受本轮影响，单击行的 diff 由 `handleRowClick` 统一承接，不加菜单项。
- 把 `showWorkingDiff` 的 `order` 数组（`:19025-19030`）改用 `diffSeedOf`：它已自带正确的 `staged` / `untracked`，`showDiff` 内 `Object.assign` 覆盖后结果相同，不改可避免动到 rail 动作。
- 改 `openDiffInSidebar`（`:17652`）或 `diffTargetOf` / `nativePreviewSeedOf`：它们读 `diffContext`，会随 D2 自动跟随；不新增第二处状态源。
- 处理「空新增文件无 hunk」：见 `§0.3` 与 R3，属既有诚实行为。
- 给 `ignored` 行开 diff：`:15152` 的守卫明确忽略行不调 `onDiff`，不改。
- 修 `api.test.mjs:692` 的 pull 基线失败：与本轮无关的既有 git 版本文案差异，如实标注。
- 补 `scripts/layout-probe.mjs` 真机截图 / 重拍 README 效果图：无干净隔离实例，且本轮无视觉变化。

### 3.3 逐条表态（该做 / 不做，不留白）

| 项 | 表态 | 依据 |
|---|---|---|
| 新增 `diffSeedOf` | 做 | `### D1` |
| `showDiff` 单点覆盖 + 依赖数组补 `summary` | 做 | `### D2` |
| `showDiff` 其余编排（`setSelectedPath` / `setDiffPath` / `setSplitTab` / `diffSeq` / `diffLast`） | 不改 | `### D2` 影响面 |
| `previewDiff` 的外部门与三向放置 | 不改 | `### D2` 影响面 |
| `openDiff` / `request('diff', …)` 调用形状 | 不改 | 只改传入的 seed 值 |
| 提交详情文件列表的 `onSelectFile` / `onOpenFile`（直接 `openDiff`，不经 `showDiff`） | 不改 | `### D2`，无 `staged`/`untracked` 字段可解析 |
| `openDiffInSidebar` / `diffContext` 结构 | 不改 | 自动跟随 |
| `pendingRowsOf` / `visibleFlatRowsOf` / `ChangeRow` / `pending:path` 键 | 不改 | `### D1` 被否决备选 |
| 宿主半、方法表、围栏、撤回 | 不做 | `§3.1` |
| 21 门词典、持久化 schema、注册 / 分区模型 | 不做 | `§3.1` |
| smoke 纯函数直驱 + 接线正则 | 做 | `### D3` |
| api 真仓库三 seed 配对用例 | 做 | `### D3` |
| `ssr-check` / `layout-probe` / 真机截图 | 前者跑既有脚本，后两者不跑并标注 | R1、`§1.2` |
| CHANGELOG Unreleased 记录 | 做 | a/4、`### D3` |
| 版本 / README / OpenSpec 归档 | 不做 | `§3.1` |
| 用户实例重启 / 替换 tarball | 不做，只给步骤 | `§3.1`、R2 |

### 3.4 最坏后果与影响范围

若修错（例如 `diffSeedOf` 把组判反）：最坏是 diff 列显示**错误文件的 patch 或仍空白**，用户看到的信息不准；影响仅限面板内 diff 列与「在右侧栏打开」的第二视图，**不写仓库、不新增网络请求以外的副作用、不改任何持久化数据**。若 `diffSeedOf` 抛异常：better-sidebar 的错误边界会吞掉整块面板（`AGENTS.md` 不变量 13 的同款风险），因此 D1 明确「绝不抛错」并让 `### D3` 的坏输入断言钉住。

### 3.5 回退路径与不可逆部分

纯客户端单点改动（一个纯函数 + 一个 `useCallback` 的函数体与依赖数组），`git revert` 或反向 patch 即可完整回退。**无不可逆部分**：无数据格式迁移、无已发布接口语义变更、无外部可见的接口变化；`previewDiff` 对新建文件从「外部通道」回到「内联通道」是 v0.37.1 既定设计的恢复，不是新语义。

### 3.6 安全与权限边界

| 既有不变式 | 本次如何保持 |
|---|---|
| 不变量 3：git 调用永远是 argv 数组，用户输入先过 `requireAbsolute` / `requireRef` / `requireRelativePath` | 宿主侧零改动；`untracked:true` 触发的 `src/host/read.js:297` 分支已有 `requireRelativePath`（`:287`）+ 仓库内围栏（`:291`）+ argv 数组 |
| 不变量 4：破坏性操作必须 `confirm:true` | 本轮只读，不新增写方法 |
| 不变量 5：两条信任围栏 | 无新路由，`src/host/http.js` 的 `isTrusted` / POST 检查不变 |
| 不变量 1：无构建、单文件客户端、基线 require 白名单 | `diffSeedOf` 是纯函数，不 require 任何模块、不新增 client entry |
| 不变量 12：hooks 依赖数组在渲染期求值 | `summary`（`:16528`）先于 `showDiff`（`:17624`）声明；`§1.1` 已确证 |
| 不变量 10：`t` 是查表函数、21 门词典键集 | 零新文案键 |
| 不变量 14：`RAIL_SPECS` 是动作条唯一权威 | 不动 |
| 同名符号 / 配置键 / 事件类型冲突 | `grep -rn 'diffSeedOf' . --exclude-dir=.git --exclude-dir=node_modules` 现命中本轮文档与 `src/client.js:11522`、`tests/smoke.mjs` 的新增用例（实现已落地），除此之外源码无同名符号；无新增配置键（`§1.1` 四个键已确证）、无新增宿主服务或 inject 声明、无新增事件类型 |
| 文档同步约定 | `CHANGELOG.md` Unreleased 倒序记录；`AGENTS.md` 不变量无需改写（本轮不改契约）；设计草稿与 `.dsh/design` 摘要一致 |

### 3.7 遗留风险（写明影响与建议，不留白）

- **R1 · `scripts/layout-probe.mjs` 未跑**：按 `AGENTS.md`，改到「有数据才出现」的 chrome 应跑该探针，它需干净隔离实例（独立 `DSH_HOME` + 端口 3099 + 发布版 CLI），本轮环境不具备。影响：没有整个 `dsh web` 实例的 pageerror 捕获与逐档 chrome 记录；已用 `§1.3` 的 React 真渲染、`### D3` 的纯函数直驱与真仓库 api 用例替代推理空白。建议：条件具备时跑 `node scripts/layout-probe.mjs "http://127.0.0.1:3099/?token=…" [out-dir]` 并核对 `.dig-diff-pane-fill` 与 `[data-pane=diff]`。
- **R2 · 用户实例装载的是 12-07 14:01 重打的 tarball**：`shasum -a 256` 比对 `/Users/fenglibin/.dsh-official/profiles/web/node_modules/dsh-ide-git/src/client.js` 与仓库 `src/client.js` 一致、链接数 1（副本），故本轮客户端半改动不会自动生效。影响：用户在真机上看不到修复。建议：重打 tarball → 重装 bundle → **由用户自己**硬刷新页面（客户端半改动无需重启宿主）；本轮不代劳、不动实例文件。确证命令：`stat -f %l <profile>/src/client.js` 与 `shasum -a 256 <profile>/src/client.js src/client.js`。
- **R3 · 0 字节新建文件只有 header 无 hunk**：`git diff --no-index` 的真实行为，`LineDiff` 显示 `lf.created` note 与空 body。影响：这类文件看起来仍「信息很少」，但它确实没有内容可显示，属诚实展示而非缺陷。建议：若用户后续明确要求给空文件更醒目的提示，单独开任务并同步 21 门词典，本轮不改渲染层。
- **R4 · 既有基线失败**：`tests/api.test.mjs:692`（用例起 `:630`，改前 `:647`/`:585`）的 `pull-diverged` 在 git 2.56.1 下返回 `git-failed`，与本轮无关；`npm test` 会保持 1 失败，验收时按「基线同败」核对，不静默跳过也不顺手修。
- **R5 · `summary` 尚未到达时点开文件**：`diffSeedOf(null, path)` 退化为 two-false（D1），与改前一致；此时列表本来无行可点，实际不可达。

### 3.8 验收条款（可独立判定）

1. `node --check src/client.js` 退出 0。
2. `node --test tests/smoke.mjs` 95/0，新增用例直驱 `diffSeedOf` 断言真实返回值；四条 `seed.*` 断言已诚实改写为 `resolved.*` 等价断言，21 门词典键集、四 needle 相关断言不受影响。
3. `node scripts/ssr-check.mjs` 四座位 OK（无可解析 react 时按设计跳过）。
4. `npm test`：189 通过 1 失败，新增 api 用例 PASS；唯一失败为 `tests/api.test.mjs:692 pull-diverged`（用例起 `:630`），与 `git archive HEAD` 的改前基线复跑结果一致。
5. `git diff --check` 无空白错误；`package.json` 与 `dsh.plugin.json` 版本一致（既有冒烟断言）。
6. `CHANGELOG.md` 的 `## Unreleased` 有本轮条目，含根因、修复、验证与 R1–R5 的如实标注。
7. 端到端语义核对：按 `§0.6` 六行对照表，新建未跟踪 / 已暂存新建拿到 new-file patch，存量修复与 commit seed 行为不变；执行证据见 `§3.9`。

### 3.9 实现后执行证据（第 12/13/14 条的可复核结论）

本轮修复已落地并真实执行，以下证据用于让不了解上下文的读者独立判断方案与现盘源码自洽：

1. `node --check src/client.js` 退出 0；`git diff --check` 退出 0；`package.json` 与 `dsh.plugin.json` 均 0.36.0。
2. `node --test tests/smoke.mjs` 95/0（新增用例 `tests/smoke.mjs:3362` 直驱 `diffSeedOf`）；`npm test` 189 通过 1 失败，唯一失败 `tests/api.test.mjs:692 pull-diverged` 为既有基线（改前 `npm test` 187/1 同样失败）。
3. `tests/api.test.mjs:298` 真仓库用例 PASS；`node --test --test-name-pattern='diff seed pairs' tests/api.test.mjs` 单独跑 1/0。
4. 临时 `DSH_HOME=/tmp/dig-ssr-home`（软链 `react@18.3.1` 与 `react-dom@18.3.1_react@18.3.1`）真跑 `node scripts/ssr-check.mjs`：四座位全 OK（1017/1017/1017/218 chars）；默认 `DSH_HOME` 无可解析 react 时脚本按设计跳过。
5. 端到端脚本用修复后的 `showDiff` 语义（`diffSeedOf` + `pendingRowsOf`）直驱宿主 `diff()`：`added.txt` → `new file mode` + `+brand new`，`staged.txt` → `new file mode` + `+staged new`，`base.txt` → `+fixed`；与 `§0.6` 六行对照表逐行一致。
6. 确证命令汇总：`grep -n 'function diffSeedOf\|const showDiff = useCallback\|const resolved = seed.hash\|\[previewDiff, openDiff, summary\]' src/client.js`（得到 11522/17624/17628/17645）；`grep -n "diff seed pairs new files\|pull-diverged" tests/api.test.mjs`（得到 298/692）。
