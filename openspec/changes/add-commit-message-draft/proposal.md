# 提交信息草稿按当前工作区自动保存

## Why

`UgitBody` 按 `UGIT_TABS[activeTab].zones` 渲染候选列，切到「历史」Tab 时 `changes` 节点不渲染 → `ChangesPanel` 卸载 → `useState('')` 的提交信息丢失，切回来输入框变空。用户要求：提交信息输入框中输入的信息，没有点击「提交」或「提交并推送」时自动保存，不能因切换 Tab 再切回来丢失；且明确「不要换仓库根据分别保存，要按当前工作区进行保存，提交成功后清空」，经选择题确认「当前工作区」= 会话 cwd 字符串 `props.cwd`。

## What Changes

- `src/client.js` 新增带成对标记的 `commit draft core` 与 `COMMIT_DRAFT_KEY='dsh-ide-git.commitDraft.v1'` 五个自足纯函数（`readCommitDraftMap`/`writeCommitDraftMap`/`commitDraftOf`/`saveCommitDraft`/`clearCommitDraft`），按 cwd 分组存 `{ [cwd]: 文本 }`；脏数据、非字符串、超长文本（20000 上限）降级与截断，空文本删键。
- `ChangesPanel` 的 `message` 改 `useState(() => commitDraftOf(props.cwd))` 懒初值恢复，新增 `updateMessage` useCallback 统一 4 个入口（两处 `onChange`、`aiRun`、`aiUndo`）写回，cwd 变化 `useEffect` 恢复该工作区自己的草稿；`submit` 成功分支函数式 `setMessage` 内部 `saveCommitDraft(props.cwd, next)` 清草稿并保留 `current === draft` 守卫，失败不动。
- `tests/smoke.mjs` 新增 v0.38.6 测试（纯函数直驱 + 接线 + README/EN 文档契约防漂移），既有 issue #35 `makeSubmit` 注入 `saveCommitDraft` 桩并补成功/失败两条断言；`CHANGELOG.md` 追加条目；两份 README 补草稿契约说明与键名。

## Capabilities

- `commit-message-draft`（新增）：按当前工作区自动保存与恢复、提交成功后清空、失败保留、脏数据容错、文档契约一致。

## Impact

仅客户端状态层 `src/client.js`、测试层 `tests/smoke.mjs`、文档层 `CHANGELOG.md`/两份 README/`docs/plans/2026-12-07-commit-draft-design.md`。`UgitBody` 渲染规则（不常驻挂载 `ChangesPanel`）、宿主半与 HTTP 路由、`submit`/`onCommit` 提交语义与 `confirm:true`、21 门词典（零新文案键）、既有 `PENDING_KEY`/`LAYOUT_KEY`/`PANES_KEY`/`TREE_KEY` schema、分区模型与三个 chrome、CSS/尺寸体系、版本号均不动；不替用户重启 `dsh web`、不动实例 `node_modules`/tarball。完整方案与核对结论见 `docs/plans/2026-12-07-commit-draft-design.md`。