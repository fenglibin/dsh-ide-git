# 实现清单

> 顺序即执行顺序：分析层（被设计依赖）→ 设计层（被实现依赖）→ 宿主业务层 + 客户端 UI 层（同一条 locale 链）→ 输入构造扩展点 → 渲染扩展点 → 客户端额度提示 → 验证层集成 → 验证层 §3 全表横切 → 文档层（依赖真实验证结果）。每条只动一层、可独立判定完成；`(covers:)` 只引用真实存在的 `req/1–2`、`design/D1–D4` 与 `ai-commit-input` 的 `#### Scenario:` 名称。阶段顺序即依赖顺序，无循环依赖，照序执行不需回头补前置条件。

## 阶段 0 — 分析与设计层（前置，无依赖）

- [x] 【分析层】`mark_analysis_done` + `record_analysis` 落盘，设计文档 §0/§1 写出采集链路、system 6 条、user 组成、调用参数与「过多·不够」各若干条；验收：`.dsh/analysis/` 有对齐记录，`grep -n '^## 1\.' docs/plans/2026-12-07-ai-commit-input-design.md` 命中且 §1.3 结论齐全 (covers: req/1, design/D4, ai-commit-input/梳理结论作为交付物)
- [x] 【设计层】`record_design` 写 `.dsh/design/` 摘要，`docs/plans/2026-12-07-ai-commit-input-design.md` 含四个 `### D` 节与 §3 验证 / §4 不做 / §5 风险；验收：`grep -n '^### D' docs/plans/2026-12-07-ai-commit-input-design.md` 得到 D1–D4 四行 (covers: design/D4, ai-commit-input/优化点边界显式表态)

## 阶段 1 — 宿主业务层 + 客户端 UI 层（依赖阶段 0 的设计）

- [x] 【宿主业务层 + 客户端 UI 层，同一条 locale 链】删 `commitLanguageOf`；`commitMessagesOf(input,userPrompt,overview)` 中文 system 7 条 + 中文 user 骨架；`aiRun` 删 `locale` 字段；同步 `smoke:1420` 切片导出、`1473-1474`/`2957` 与 `api.test:1127` 的英文骨架断言；验收：`node --check src/host/commit-message.js` 通过，`grep -rn 'payload.locale\|commitLanguageOf\|locale: activeLocaleOf' src/` 为空，system 含「简体中文」 (covers: req/1, design/D1, ai-commit-input/中文界面与其它界面都得到中文要求, ai-commit-input/自定义 prompt 显式覆盖语言)
- [x] 【宿主业务层·输入构造扩展点】`commitInputOf` 增第 4 参数 `untrackedPatch`，新增 `COMMIT_SECTIONS` 与 `commitSkipOf`，`commitMessage` 对前 60 个未跟踪文件串行复用 `read.js:286` 的 `--no-index` 路径并合并 `truncated`；验收：`node --check src/host/commit-message.js` 通过，smoke 直驱三参调用结果不变、section 归属为 staged/unstaged/untracked、`commitSkipOf` 与 `COMMIT_BINARY` 口径一致 (covers: req/1, design/D2, ai-commit-input/三段 diff 分区与预算不变, ai-commit-input/三种变更同时在时输入完整)
- [x] 【宿主业务层·渲染扩展点】新增 `commitOverviewOf(sums)`，`commitMessagesOf` 按 section 分组渲染三段标题并把概览置顶；验收：smoke 直驱真实 `summary` 形状得到 `# 变更概览` / 四组计数 / `[状态字母] 路径 (+N -M)` / 路径换行清洗与 200 行上限，三段标题顺序为 staged<unstaged<untracked (covers: req/1, design/D2, ai-commit-input/结构化变更概览作为 DATA, ai-commit-input/三段 diff 分区与预算不变)
- [x] 【客户端 UI 层】删 compact 按钮 `title`、compact 整行 span、非 compact hint span 三处 JSX，清 21 门词典 `changes.aiQuota` 键与两条孤儿 CSS；验收：`grep -rn 'changes.aiQuota\|dig-commit-ai-hint' src/` 为空、smoke 21 门键集相等性断言通过、`node --check src/client.js` 通过 (covers: req/2, design/D3, ai-commit-input/额度提示从两种布局消失)

## 阶段 2 — 验证层（严格依赖阶段 1）

- [x] 【验证层/集成】`tests/api.test.mjs` 新增 staged + 同文件未暂存 + 新建未跟踪三变更同时在的真仓库用例，断言 `seen[0]` 的 system / 概览 / 三段标题 / `brand new content`；验收：`node --test --test-name-pattern="Chinese baseline" tests/api.test.mjs` 输出 `1 pass` `0 fail` (covers: req/1, design/D1, design/D2, ai-commit-input/三种变更同时在时输入完整, ai-commit-input/中文界面与其它界面都得到中文要求)
- [x] 【验证层/§3 全表横切】跑 `npm test`、临时 `DSH_HOME` 的 `ssr-check` 四座位、`openspec validate --changes --strict --json`、`git diff --check`，并用 `git archive HEAD` 复跑 `pull defaults to merge` 确认基线失败；验收：187 通过 1 既有基线失败、四座位 OK、三个历史 change 全 valid、无空白错误 (covers: req/1, req/2, design/D1, design/D2, design/D3, ai-commit-input/既有只读与信任围栏不变, ai-commit-input/21 门词典键集仍一致)

## 阶段 3 — 文档层（依赖阶段 2 的真实验证结果）

- [x] 【文档层】`CHANGELOG.md` Unreleased 写本轮条目（梳理结论 / 语义变更标注 / 遗留风险 / 验证数值），`record_change` 留变更记录；验收：`grep -n 'AI 写提交信息:中文硬基线' CHANGELOG.md` 命中、`record_change` 返回 `changeCount=1` (covers: design/D4, ai-commit-input/优化点边界显式表态)
