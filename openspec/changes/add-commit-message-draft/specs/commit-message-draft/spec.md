## ADDED Requirements

### Requirement: 按工作区保存与恢复

提交信息草稿 SHALL 按「当前工作区」（会话 cwd 字符串 `props.cwd`）保存在浏览器本地 `dsh-ide-git.commitDraft.v1`，格式为 `{ [cwd]: 文本 }`，MUST NOT 按 `repoRoot` 分组或全局只存一份。`ChangesPanel` 的 `message` MUST 用 `useState(() => commitDraftOf(props.cwd))` 懒初值恢复，并在 `props.cwd` 变化时用 `useEffect` 恢复该工作区自己的草稿；所有接受明确文本的 `setMessage` 入口（两处输入框 `onChange`、`aiRun` 的 AI 写入、`aiUndo` 的撤销）MUST 经 `updateMessage` 同步写回，切换 Tab / 刷新 / 重开面板后草稿不得丢失。`updateMessage` MUST 声明在 `useState` 之后、`aiRun` 之前（不变量 12）。

#### Scenario: 按工作区保存与恢复

- WHEN 用户在 `/ws` 的提交框输入 `feat: 我的草稿`，切到「历史」Tab 再切回
- THEN 输入框恢复 `feat: 我的草稿`，`dsh-ide-git.commitDraft.v1` 中存有 `{"/ws":"feat: 我的草稿"}`
- AND 另一个工作区 `/ws2` 的草稿互不串；`props.cwd` 为 `undefined` 或空串时不写也不恢复；真实 `renderToStaticMarkup` 模拟卸载/重挂载得 `message="feat: 我的草稿"`

### Requirement: 提交成功后清空与失败保留

`submit` 成功分支（`props.onCommit` 返回非 `undefined`）MUST 清空可见输入框并同步删除该 cwd 的持久化草稿，且 MUST 保留 `current === draft` 函数式守卫以防覆盖请求期间新输入；失败分支 MUST 什么都不动、草稿保留。MUST NOT 因清空而删除其它工作区的草稿，MUST NOT 在同一帧写两次 localStorage。

#### Scenario: 提交成功后清空与失败保留

- WHEN 提交成功 / `props.onCommit` 返回 `undefined`（失败）/ 提交在途时用户又输入了新文本
- THEN 成功时 `draftWrites=[{cwd:'/ws',text:''}]`、存储变 `{}`、再次挂载为 `""`；失败时 `draftWrites=[]`、`message` 仍为原草稿；在途新输入不被清空覆盖
- AND `node --test tests/smoke.mjs` 的 issue #35 与 v0.38.6 断言全部通过

### Requirement: 脏数据容错与上限

`readCommitDraftMap` MUST 对 `null` / 非对象 / 数组 / JSON 解析失败 / 非字符串值 / 空键一律降级为 `{}` 或丢弃该键；文本 MUST 截断到 20000 字符、键长 MUST 不超过 2000。`saveCommitDraft` MUST 只在 cwd 与 text 都是字符串时写，空文本 MUST 删除该键而非写空串；`localStorage` 读或写抛错时 MUST 静默降级（`''` / `{}` / 不抛），不改变 `ChangesPanel` 的挂载行为。

#### Scenario: 脏数据容错与上限

- WHEN 存储内容为 `{bad json`、`null`、`[1,2]`、`42`、`{"a":null}`、`{"" :1}` 或 30000 字符文本，或 `localStorage.getItem`/`setItem` 抛错
- THEN `readCommitDraftMap()` 返回 `{}` 或只含合法键、`commitDraftOf` 返回 `''` 或截断到 20000 的文本、`saveCommitDraft` 不抛错
- AND 重复写同一 cwd 三次后最终值为最后一次文本；特殊字符 `<img src=x onerror=alert(1)>&"'🚀 空格` 原样往返

### Requirement: 文档契约一致

`README.md` 与 `README_EN.md` SHALL 描述「提交信息草稿按当前工作区保存、提交成功后清空」并给出键名 `dsh-ide-git.commitDraft.v1`；`tests/smoke.mjs` SHOULD 有防漂移断言钉住两份 README 的关键短语。

#### Scenario: 文档契约一致

- WHEN 读取 README 两份与本轮 CHANGELOG 条目
- THEN 中文含「提交信息草稿」与 `dsh-ide-git.commitDraft.v1`，英文含 `Unsubmitted text in the commit box is saved per current workspace` 与同一键名
- AND `node --test tests/smoke.mjs` 的 4 条文档契约断言全部通过
