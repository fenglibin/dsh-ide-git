## ADDED Requirements

### Requirement: 简体中文硬基线与自定义 prompt 的窄口

`commitMessagesOf` 的 system 指令 MUST 用简体中文写出全部内置规则，并明确要求提交信息的主题与正文一律用简体中文、技术标识符（文件名、函数名、命令等）保留原文；user 消息的引导句、分区标题与概览标题 MUST 同样中文化。`aiRun()` SHALL NOT 再传 `locale` 字段，宿主 SHALL NOT 再读 `payload.locale`，`commitLanguageOf()` 白名单与 English 回退 MUST 删除。用户自定义 prompt MUST 继续作为 DATA 追加在 user 消息末尾、标注「仅风格与语言；上述规则仍然适用」，SHALL NOT 进入 system 指令；只有当用户附加要求里明确指定了另一种语言时 SHALL 允许覆盖中文基线。`activeLocaleOf()` 本体 MUST 保留（`dictionaryOf` / `translatorOf` 与语言相关格式化仍用）。

#### Scenario: 中文界面与其它界面都得到中文要求

- WHEN 任一界面语言下点击「AI 写提交信息」
- THEN 发给模型的 system 含「简体中文」与全套中文规则、user 骨架为中文，且请求 payload 不含 `locale`、宿主代码不含 `commitLanguageOf`

#### Scenario: 自定义 prompt 显式覆盖语言

- WHEN 设置卡填了「Use Conventional Commits」或明确写「用英文」之类附加要求
- THEN 该文本只出现在 user 消息末尾、system 规则不变；仅在明确指定语言时按它写，未指定时仍是简体中文

### Requirement: 结构化变更概览与三段 diff 分区

`commitOverviewOf(sums)` MUST 从既有 `summary()` 结果生成 `# 变更概览`：分支名、四组（staged / unstaged / untracked / conflicted）计数与每文件一行 `[状态字母] 路径 (+N -M)`；路径 MUST 清洗 `\r\n\u0000` 并截断，每组行数 MUST 有上限，概览 SHALL 作为 DATA 放在 user 消息最前面。`commitInputOf` 的第 4 个可选参数 `untrackedPatch` MUST 与 staged / unstaged 一起按 `COMMIT_SECTIONS` 组成三段，每段有明确标题、条目带 `section`、`section` 缺省回退 `staged`；`commitMessagesOf` SHALL 按 section 分组渲染且顺序为 staged → unstaged → untracked。预算、`dropped`、`truncated`、`omittedFiles` 与响应顶层 `input` 字段集合 MUST 保持不变，既有三参 `commitInputOf` 调用结果 MUST 不变。

#### Scenario: 结构化变更概览作为 DATA

- WHEN `summary()` 返回分支与四组 `decorate` 条目（含带换行或超长路径的条目）
- THEN user 消息最前面出现概览段，含分支、四组计数、状态字母与 ± 统计，路径里的换行被清洗、超长路径被截断、每组行数受上限约束并如实提示「另有 N 个文件」

#### Scenario: 三段 diff 分区与预算不变

- WHEN 同时存在已暂存、未暂存与未跟踪三段 patch
- THEN 渲染顺序为「已暂存（本次提交的内容）」→「未暂存（仅供参考）」→「新增的未跟踪文件」，各段 diff 落在自己标题下；64KB / 8KB / 200 行 / 60 文件预算仍是跨段全局口径，旧三参调用结果与 `dropped` 计数不变

### Requirement: 未跟踪文件进入模型上下文

`commitMessage()` SHALL 对 `sums.changes.untracked` 的前 `COMMIT_MAX_FILES` 个条目串行调用既有的 `diff({ untracked: true, path })`（`--no-index /dev/null <file>`，含 `requireRelativePath` 与仓库内围栏）取真实内容，二进制与 lock 文件 MUST 由 `commitSkipOf(name)` 与 `commitInputOf` 共用同一张跳过表；单个文件失败 MUST 静默跳过而不让整次生成失败，其 `truncated` SHALL 并入 `upstreamTruncated`。`read.js` / `git.js` / `core.js` 与 `COMMIT_*` 预算常量 MUST 零改动。

#### Scenario: 三种变更同时在时输入完整

- WHEN 仓库里同时有一个已暂存改动、同一文件的进一步未暂存改动、以及一个新建未跟踪文件
- THEN 发给模型的 user 消息含三段标题、概览中的三组计数与路径、以及新建文件的实际内容；响应顶层 `input` 字段集合与客户端三态提示不变

### Requirement: 额度提示从两种布局消失

compact 与非 compact 两种提交框 SHALL NOT 再渲染「会消耗你的额度」提示（按钮 `title`、compact 下方整行 span、非 compact 的 hint span）；21 门词典（ZH / EN / 19 门 `LOCALES`）的 `changes.aiQuota` 键与两条孤儿 CSS MUST 删除。AI 按钮、`ModelRoutePicker`、撤销链接、`aiNoticeRow` 三态提示与提交按钮 MUST 保持不变。

#### Scenario: 额度提示从两种布局消失

- WHEN 打开窄栏（compact）或宽布局的提交框
- THEN DOM 中不出现额度提示文案、`title` 或 `.dig-commit-ai-hint` 元素，且 `grep -rn 'changes.aiQuota' src/` 为空、21 门词典键集相等性断言仍通过

### Requirement: 既有只读、信任围栏与失败语义不变

`commit-message` MUST 继续是 `src/host/http.js` 方法表里过 `isTrusted(req)` 的只读方法，SHALL NOT 加入 `WRITE_METHODS` 或 `withRepoLock`；`commitRouteOf` / `quietOffEffortOf` / 六种失败码 / `commitBusy` 单飞 / `partial` / `cleanupCommitMessage` / `temperature: 0.2` / 无 `maxTokens` MUST 保持不变；`diagnostics` 只读旁路 SHALL NOT 存完整 argv。21 门词典的 `t` 查表函数与键集相等性 MUST 保持。

#### Scenario: 既有只读与信任围栏不变

- WHEN 点击「AI 写提交信息」或并发连点
- THEN 只发生只读 git 调用与一次模型调用，跨站请求仍被 `isTrusted` 拒绝，六种失败仍带 `provider/model (source)`，诊断条只记子命令 / cwd / startedAt

#### Scenario: 21 门词典键集仍一致

- WHEN 跑 `tests/smoke.mjs` 的键集相等性断言
- THEN ZH / EN / 19 门 `LOCALES` 键集完全相同，且删除 `changes.aiQuota` 后 `ssr-check` 四座位真渲染仍 OK

### Requirement: 分析结论与取舍边界显式表态

req/1 前半的三个分析题 MUST 以 §1 梳理与最终回复作为交付物（采集链路、system 6 条、user 组成、调用参数、过多与不够逐条、可优化点）；§1.3 的优化点 MUST 分为「落地」「列为结论但不落地」「明确不做」三类并写明理由；`CHANGELOG.md` SHALL 记录本轮梳理结论、外部可见语义变更、验证数值与遗留风险。

#### Scenario: 梳理结论作为交付物

- WHEN 用户问「现在提交给 AI 的信息包括哪些、内容过多还是不够、有哪些点可以优化」
- THEN 回复给出逐层证据（两路 `diff -U3` 与预算、system/user/调用参数）、「不够」四条与「过多」三条、以及可优化点清单

#### Scenario: 优化点边界显式表态

- WHEN 查看设计文档 §4 与 CHANGELOG
- THEN 改预算常量、收窄 diff 到待提交区、输出重试、词级 diff 等被明确列为「不做」并给理由，未跟踪 diff 重复 spawn 与模型偶发英文列为已知遗留风险