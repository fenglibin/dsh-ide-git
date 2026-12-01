- graded l1 by fallback (68 chars vs floor 200; grading response named no grade: )
- [revision 7] 实现「待提交」去重（src/client.js 纯客户端渲染层，宿主半零改动）：

D1：ChangesPanel.changeItems 的 ugit 扁平分支构造 flat 循环里，跳过 pendingPaths.has(item.path) 的条目（五组 conflicted/staged/unstaged/untracked/ignored 一律过滤），文件进待提交后从上方平铺列表隐藏，只留底部待提交区；移出后过滤解除自动回归。props.pendingPaths 已在 changeItems 依赖数组中，加入即触发重算。

D2：新增 visibleChangeCount（ugit 下 = 四组 conflicted/staged/unstaged/untracked 中未被 pendingPaths 标记的个数，不含 ignored，与现状 total 口径一致；非 ugit 下 = 原 total）；头部「变更 N」徽标改用 visibleChangeCount；空态条件收紧为「visibleChangeCount===0 && ignored.length===0 且（非 ugit 或 pendingPaths.size===0）」，避免「没有变更」空态与底部「待提交 N」并存。

D3：refresh/待提交变化选中清理 effect 构造 alive 时对四组 entry 仅在 !pendingPaths.has(path) 时才 add group 键（pending:path 键照旧）；Ctrl+A 遍历四组时跳过 pending 路径，只选仍显示的文件；Shift 范围/框选基于渲染项自然正确、未改。

验证：node --check 通过；tests/smoke.mjs 92/0（更新 v0.26.2 头部徽标断言 + 新增 v0.38.0 去重断言块）；scripts/ssr-check.mjs 四座位 OK；npm test 184 通过、仅 api.test.mjs:585 pull defaults to merge 基线失败（git-failed vs pull-diverged，宿主 pull 语义，与本次客户端改动无关，HEAD 基线已知失败）；git diff --check 无空白错误。
- [revision 9] 范围核对与真实执行证据（验收组第一条）：

【改动文件与承接】共 2 个 tracked 文件改动 + 4 个未跟踪产物（.dsh 分析/变更/设计记录 + docs 设计草稿，均属交付记录非夹带代码）。
- src/client.js：D1 过滤（15330 行 visibleFlatRowsOf）、D2 计数与空态（15122–15129 行 visibleChangeCountOf + 15501 行徽标 + 15550 行空态条件）、D3 选中态（refresh 清理 18102–18106 行、Ctrl+A 18156–18160 行）。新增模块级纯函数块 11483–11514 行（pendingIsMarked / visibleFlatRowsOf / visibleChangeCountOf），供 smoke 直驱。
- tests/smoke.mjs：更新 v0.26.2 徽标断言（1239 行 String(visibleChangeCount)），新增 v0.38.0 待提交去重测试（3053 行起），改为直驱执行纯函数拿真实返回值。

【真实执行证据】
1. node --check src/client.js → 无输出（语法通过）。
2. node --test tests/smoke.mjs → 92 通过 0 失败；其中待提交去重测试直驱执行真实返回值：无 pending 时 visibleFlatRowsOf 返回 6 行、visibleChangeCountOf 返回 5（ignored 排除）；pending={'b.txt','u.txt'} 时 flat 过滤后剩 ['a.txt','c.txt','d.txt','node_modules/']（4 行）、count=3；移出 u.txt 后恢复 ['a.txt','b.txt','c.txt','d.txt','node_modules/']；pendingIsMarked(undefined/null) 返回 false、标记命中返回 true。
3. node scripts/ssr-check.mjs → 四座位全 OK（1017/1017/1017/218 chars）。
4. npm test → 184 通过 1 失败；唯一失败 api.test.mjs:585「pull defaults to merge」断言 git-failed vs pull-diverged，属宿主 pull 语义的既有基线失败（与本次纯客户端改动无关）。
5. git diff --check → 无空白错误。

【无夹带】改动无调试残留、无一次性代码、无被注释/跳过的测试。纯函数提取是「实现与测试共用同一份规则」而非脱需求重构，理由：验收要求真实执行证据，正则断言只是只读代码；提取后实现直接调用纯函数，测试直驱同一函数，消除了「测试对象与生产实现不一致」的风险。
- [revision 10] 边界与跨边界契约核对（验收组第二条）：

【实际查了什么——边界与异常场景，全部直驱纯函数拿真实返回值】
1. 空值：pendingIsMarked(undefined,'x')=false、pendingIsMarked(null,'x')=false（集合缺省不误判）；visibleFlatRowsOf(groups,new Set()) 无 pending 时 6 行、visibleChangeCountOf 5（ignored 排除）；空 groups → 空列表、计数 0。
2. 边界值：全进待提交（a/b/c/d/u 全标记）→ 可见计数 0、空态收紧为「列表与待提交区都为空才显示」；特殊字符路径（'dir/a b.txt' 空格、'x\n' 换行、'中文文件.md' unicode）按精确字符串比较、无归一化，标记 'dir/a b.txt' 后其余照常显示。
3. 失败路径/权限/并发/超时：本次纯客户端渲染层改动，不新增任何请求、路由、持久化写入路径——无非法输入拒绝、无凭据、无网络/下游依赖、无并发写（纯函数无状态、同步无副作用），这些类别对本次改动不适用（理由：改动只读 pendingPaths 集合做列表派生与选中态清理，不触宿主 API、不写 localStorage、不发起 I/O）。
4. 错误分类：纯函数不抛异常（pendingPaths 为 null/undefined 时安全降级），无信息失败/静默吞错均不存在；既有 request()/AbortController 超时兜底为基线，本次未改。

【跨边界契约——生产者↔消费者逐项配对】
- 会话事件：本次未新增/修改任何会话事件类型或 payload，不适用。
- 工具/协议：未新增/修改宿主方法表、参数 schema、返回结构、错误码，不适用（改动纯客户端）。
- 持久化：PENDING_KEY（dsh-ide-git.pending.v1）schema 未变；smoke 3037–3039 行断言仍在（坏 JSON/null/数组降级 {}、非字符串元素装载时过滤）；本次只读 pendingPaths 集合做过滤，不写回。生产方（togglePending/removePendingMany/removePendingAll，仍写 Set<string>）与消费方（visibleFlatRowsOf/visibleChangeCountOf/D3 清理，仍读 .has(path) 字符串）字段一致。
- 配置：未新增配置字段，不适用。
- 文档与代码：CHANGELOG Unreleased 新增「待提交去重」条目，描述与实际实现一致；设计文档（docs/plans + .dsh/design）已同步。
- 多实现一致性：单一实现（src/client.js），无多语言绑定/双 SDK，序列化格式与枚举取值不变。

【修复与补测试】
- 新增 smoke 边界断言（空集合/全进待提交/特殊字符/空 groups/null·undefined 兜底），92/0 全绿。
- 补齐 CHANGELOG Unreleased 条目（变更记录纪律）。

【剩余风险】
- 真机 layout-probe 需隔离实例（发布版 CLI + 干净 DSH_HOME），本轮环境不具备，如实标注未跑真机探针；渲染层正确性由 smoke 直驱纯函数 + ssr-check 四座位兜底。
- npm test 唯一失败 api.test.mjs:585 pull defaults to merge（git-failed vs pull-diverged）为宿主 pull 语义既有基线失败，与本次纯客户端改动无关。

【最终验证】node --check src/client.js 通过；smoke 92/0；ssr-check 四座位 OK；git diff --check 无空白错误；改动 3 文件（CHANGELOG/src/client.js/tests/smoke.mjs）。
- [revision 12] coverage confirmation: 两份 design 记录均已实现并有真实执行证据：D1（visibleFlatRowsOf 过滤 pending 路径，src/client.js 15330 行调用）、D2（visibleChangeCountOf 计数 + 空态收紧，15122–15129/15501/15550 行）、D3（refresh 清理 18102–18106 行 + Ctrl+A 18156–18160 行跳过 pending）、D4（移出/清空/忽略跳过零改动）全部落地，smoke 直驱纯函数 92/0、ssr-check 四座位 OK、git diff --check 干净。无未实现的 design/spec 点。
