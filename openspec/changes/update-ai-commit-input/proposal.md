# AI 写提交信息：中文硬基线、输入信息增强与额度提示移除

## Why

用户两问：①梳理「变更」下面「AI 写提交信息」现在提交给 AI 的信息有哪些、内容过多还是不够、有哪些可优化点，并指出「生成的提交信息不少时候都是英文」，要求生成中文提交信息；②去掉按钮旁「会消耗你的额度」的提示——「使用的用户知道自己的行为以及结果，不用刻意提醒」。

源码核查结论（完整梳理见 `docs/plans/2026-12-07-ai-commit-input-design.md` §1）：发给模型的是两路 `git diff -U3`（staged + 未暂存，各 400KB 上限）经 `commitInputOf` 按 64KB / 8KB 单文件 / 200 行 / 60 文件预算裁剪后的 `diff --git` 补丁、6 条全英文 system 规则、英文引导句与设置卡 `commitPrompt`（≤2000 字符、style-only）。**不够**：未跟踪文件完全不在 `git diff` 里；没有分支/状态分组/文件清单/±统计；staged 与未暂存无标注地拼成一段（同文件两段 `diff --git`）；语言要求只是 system 最后一条且白名单外回退 `English`，加上英文引导句与 diff 里的英文标识符，导致「不少时候是英文」。**过多**：64KB / 60 文件逐行补丁对一句话 subject 噪声大、`-U3` 上下文密度低、两路合并有重复 diff。

用户在澄清选择题里确认范围「语言+输入信息一起落地」，明确不动预算常量、模型路由、不跨客户端传新字段。

## What Changes

- **简体中文硬基线**：删 `commitLanguageOf()` 白名单与 `locale` 传递链（客户端 `aiRun` 的 `locale: activeLocaleOf(props.ctx)`、宿主 `commitMessagesOf` 的第三参数 `payload.locale`）；`commitMessagesOf(input, userPrompt, overview)` 的 system 7 条与 user 骨架全部中文化，要求主题与正文一律用简体中文、技术标识符保留原文，并留窄口「只有当用户附加要求里明确指定了另一种语言时才按它写」。`activeLocaleOf()` 本体保留（词典与日期格式化仍用）。
- **输入信息增强**（全部在 `src/host/commit-message.js`）：`commitInputOf` 增第 4 参数 `untrackedPatch`，三路 patch 按 `COMMIT_SECTIONS` 标注「已暂存（本次提交的内容）」「未暂存（仅供参考）」「新增的未跟踪文件」；新增纯函数 `commitOverviewOf(sums)` 从既有 `summary()` 结果生成 `# 变更概览`（分支、四组计数、`[状态字母] 路径 (+N -M)`、路径清洗与上限）；新增 `commitSkipOf(name)` 统一二进制 / lock 跳过口径；`commitMessage()` 对前 60 个未跟踪文件串行复用 `read.js:286` 的既有 `diff({ untracked: true, path })` 取真实内容，单文件失败静默跳过、`truncated` 并入 `upstreamTruncated`。
- **去掉额度提示**：compact 的按钮 `title`、compact 下方整行 span、非 compact 的 hint span 三处 JSX 删除，21 门词典的 `changes.aiQuota` 键与两条孤儿 CSS 一并清零。
- **验证与记录**：`tests/smoke.mjs` 更新因中文化失效的 5 处断言并新增纯函数/清零断言，`tests/api.test.mjs` 新增三种变更同时在的真仓库集成用例，`CHANGELOG.md` 记录梳理结论、语义变更、验证数值与遗留风险。

**外部可见的语义变更**：生成语言从「跟随界面语言（白名单外 English）」变为「一律简体中文」，且请求 payload 的 `locale` 字段不再被宿主消费。上一轮 `fadcd0f` 的历史归档要求 `openspec/changes/update-commit-ai-pending-composer/specs/ai-commit-language/spec.md` 不改，语义取代关系记在设计文档 §0.3 / §5.4 与 CHANGELOG。

## Capabilities

- `ai-commit-input`（新增）：中文硬基线、结构化变更概览、三段 diff 分区与未跟踪文件补丁；额度提示消失；预算、路由、失败码与单飞不变。

## Impact

`src/host/commit-message.js`（业务逻辑层）、`src/client.js`（AI 按钮 payload 与两个布局的提交框 JSX / 21 门词典 / CSS）、`tests/smoke.mjs` 与 `tests/api.test.mjs`、`CHANGELOG.md`、`docs/plans/`。`read.js` / `git.js` / `core.js` / `http.js` 方法表与信任围栏、`src/host/config.js` 的 Config 字段、`COMMIT_*` 预算常量、模型路由、六种失败码、`commitBusy` 单飞、响应顶层 `input` 字段集合、客户端三态提示、模型选择器、撤销链接、提交按钮与用户实例文件均不动。按 AGENTS.md 纪律不替用户重启 `dsh web`：宿主半改动只提示用户自己重启后生效。