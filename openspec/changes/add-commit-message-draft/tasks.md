# 实现清单

> 顺序即执行顺序：客户端持久化层（D1）→ 组件层（D2/D3）→ 测试层（D4）→ 验证层（D4）→ 文档与设计层（D4/D5）。被依赖的条目排在前，无循环依赖，照序执行不需回头补前置条件。每条只动一层、可独立判定完成；`(covers:)` 只引用真实存在的 `req/1–3` 与 `design/D1–D5` 及 `commit-message-draft` 的 `#### Scenario:` 名称。

## 阶段 1 — 客户端持久化层（`src/client.js`）

- [x] 【客户端/持久化层】D1：新增 `COMMIT_DRAFT_KEY='dsh-ide-git.commitDraft.v1'`、`COMMIT_DRAFT_MAX=20000` 与 `readCommitDraftMap`/`writeCommitDraftMap`（脏数据降级、截断上限）；验收：直驱 core 得四种损坏文档下 `readCommitDraftMap()` 为 `{}`、30000 字符截断到 20000 (covers: req/1, req/3, design/D1, commit-message-draft/脏数据容错与上限)
- [x] 【客户端/持久化层】D1：补 `commitDraftOf`/`saveCommitDraft`/`clearCommitDraft`（按 cwd 分组、非字符串不写、空文本删键）；验收：直驱得 `saveCommitDraft('/ws','hello')` 后 `commitDraftOf('/ws')='hello'`、两 cwd 互不串、`clearCommitDraft` 只删该键 (covers: req/1, req/2, req/3, design/D1, commit-message-draft/按工作区保存与恢复)

## 阶段 2 — 客户端组件层（`src/client.js`）

- [x] 【客户端/组件层】D2：`ChangesPanel` 改 `useState(() => commitDraftOf(props.cwd))` 懒初值与 cwd 变化 `useEffect` 恢复；验收：两处 `grep -n` 命中、真实 `renderToStaticMarkup` 模拟卸载重挂载得 `message='feat: 我的草稿'` (covers: req/1, req/3, design/D2, commit-message-draft/按工作区保存与恢复)
- [x] 【客户端/组件层】D2：新增 `updateMessage` useCallback（声明在 `useState` 之后、`aiRun` 之前）并统一 4 个入口（两处 `onChange`、`aiRun`、`aiUndo`）；验收：`grep -o 'updateMessage('` 计数 4、无裸 `onChange: (event) => setMessage`、`node --check` 退出 0 (covers: req/1, design/D2, commit-message-draft/按工作区保存与恢复)
- [x] 【客户端/组件层】D3：`submit` 成功分支函数式 `setMessage` 内部 `saveCommitDraft(props.cwd, next)` 清草稿、保留 `current === draft` 守卫、失败不动；验收：smoke 的 `makeSubmit` 桩得成功 `draftWrites=[{cwd:'/ws',text:''}]`、失败 `[]`、真实模拟提交后存储 `{}` (covers: req/2, design/D3, commit-message-draft/提交成功后清空与失败保留)

## 阶段 3 — 测试层

- [x] 【测试层】D4：补 v0.38.6 smoke 测试（纯函数直驱 + 懒初值/`updateMessage`/cwd effect/函数式写回/尺寸与 21 门词典接线断言），并给既有 issue #35 `makeSubmit` 注入 `saveCommitDraft` 桩补成功/失败两条断言、补 4 条 README/EN 文档契约防漂移断言；验收：`node --test tests/smoke.mjs` 输出 `pass 98 / fail 0`，且 `grep -n "README documents the commit draft\|README_EN documents the commit draft\|README names the draft storage key\|README_EN names the draft storage key" tests/smoke.mjs` 四处命中 (covers: design/D4, commit-message-draft/脏数据容错与上限, commit-message-draft/文档契约一致)

## 阶段 4 — 验证层

- [x] 【验证层】D4 跑全套自检并如实标注：`node --check` 退出 0、`ssr-check` 四座位 `1017/1017/1017/218 chars - OK`、`npm test` `192 pass / 1 fail`（唯一失败 `tests/api.test.mjs:643` 经 `git archive HEAD` 基线复跑同样失败）、`git diff --check` 无输出；另直驱 core 触发空值/超长/特殊字符/重复写/localStorage 抛错、宿主 summary 路由 3 用例真跑通过；验收：各命令输出与 `CHANGELOG.md` 记录逐字一致 (covers: design/D4, design/D5, commit-message-draft/脏数据容错与上限)

## 阶段 5 — 文档与设计层

- [x] 【文档/交付层】D5：`CHANGELOG.md` 的 `## Unreleased` 追加本轮条目（根因、文档同步、验证结果、基线失败、layout-probe 未跑、实例需重新打包由用户自己硬刷新）；`README.md`/`README_EN.md` 补「提交信息草稿按当前工作区保存、提交成功后清空」说明与键名；验收：`grep -n '提交信息草稿' README.md` 与 `grep -n 'Unsubmitted text in the commit box' README_EN.md` 命中 (covers: design/D4, design/D5, commit-message-draft/文档契约一致)
- [x] 【设计层】D5：把两次选择题、根因与 D1–D5 决策写入 `docs/plans/2026-12-07-commit-draft-design.md`（§0 表格 req/1-3、§0.2 反向追溯、D1–D5 节、D5 不做清单与双向追溯修订），并在设计组第二轮核对后刷新实现后行号、裁决 D2/D3 同一处 `submit` 成功分支以 D2 为准、补记 README 文档契约修复与 l2 债务；验收：`grep -n '^### D5'` 命中、`grep -c '^### D'` = 5、`grep -n '双向追溯与独立可判断性'` 命中、`grep -nE '14500|15161|16817|本任务为 l1'` 无命中 (covers: req/1, req/2, req/3, design/D5)
- [x] 【OpenSpec 层】保证 `openspec/changes/add-commit-message-draft/` 四件套自洽：`design.md` 三级标题恰为 `### D1`–`### D5`、`tasks.md` 每条 `- [x]` 行尾都带 `(covers:)`、`specs/commit-message-draft/spec.md` 每条 delta 需求至少一个 `#### Scenario:` 与 SHALL/MUST、`proposal.md` 的 Capabilities 与 spec capability 目录名一致；验收：`openspec validate add-commit-message-draft --strict --json` 退出 0 且 `summary.totals.failed` = 0 (covers: req/1, req/2, req/3, design/D4, design/D5)
