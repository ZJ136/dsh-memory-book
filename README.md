# 回忆册 · Memory Book

给 DeepSeek Harness（DSH）用的本地优先共享长期记忆插件。它把长期记忆做成一个可复用的 `memoryBook` 服务，并在输入框下方提供「回忆」面板，同时给 Agent 工具和 dsh-pet 提供记忆能力。

版本 0.5.0，MIT 许可证。已在 DSH 0.3.0-rc.4 与 dsh-pet 0.4.14 上使用。

GitHub：<https://github.com/ZJ136/dsh-memory-book>

## 功能

- **长期记忆**：保存事实、偏好、关系、事件、约定、备注；支持类型、作用域、标签、重要性、置顶、编辑与遗忘。忘记会先进入回收站，可恢复或清空。
- **候选确认**：dsh-pet 中像「我喜欢猫」这样的陈述先进入「待确认」，确认前不参与召回；可以确认、编辑、忽略，或批量确认/忽略。
- **宠物对话片段**：保存 dsh-pet 的问答回合，支持按宠物检索、单独忘记（同样进入回收站）；默认最多 1000 条。
- **记忆范围控制**：把当前会话排除出长期记忆；管理已排除的会话并随时重新纳入；用常驻总开关或按宠物暂停/恢复 dsh-pet 记忆。
- **备份与迁移**：界面可导出 JSON、合并导入；每次导入/替换前自动保存快照；也可通过服务 API 完整导出或替换。
- **可解释召回**：召回结果带分数与命中原因（精确短语、匹配词、置顶、重要性、时间），并支持可配置的召回预算。
- **原文检索**：跨 DSH 会话按字面检索原始消息，返回来源会话、日期与片段，并可打开原会话。
- **统一只读检索**：一个标签页联合搜索长期记忆、会话原文、当前工作区文本文件、当前会话 Timeline 任务树和宠物片段；结果保留来源标签、路径/行号、时间与可用性，可打开来源会话；不写入任何来源。
- **Agent 工具**：`memory_search`（原文）、`memory_recall`、`memory_remember`、`memory_forget`（进入回收站）、`memory_restore`（恢复）、`memory_unified_search`（全源只读检索）。
- **dsh-pet provider**：注册 id 为 `memory-book`、名称为「回忆册长期记忆」的可选 provider。
- **纯本地**：无网络请求、无遥测；默认存储为 `$DSH_HOME/memory-book/memories.json`。

## 安装

从本地目录安装：

1. 克隆本仓库到任意目录。
2. 在 DSH 的 **Plugins / 插件** 页面选择 **Add plugin / 添加插件**，选中这个文件夹（含 `package.json` 的目录）。
3. 在插件列表中启用「回忆册 / Memory Book」。

或在有 `plugin_manager` 的会话里以包目录的绝对路径调用 `install_bundle`。包名使用 DSH 本地 bundle 惯例的 `@local/dsh-memory-book`；它通过本地目录安装，不需要 npm 发布。重启 DSH 后仍保留安装。

要求 DSH `^0.3.0-rc.4`。dsh-pet 是可选的：没装时插件仍可独立工作。

## 使用

点击输入框下方的「回忆」：

- **长期记忆**（默认标签页）：显示「生效 / 待确认 / 置顶 / 回收站」统计与「记一条」按钮；卡片展示类型、作用域、置顶、日期、正文与来源；支持置顶/取消置顶、编辑、两段式忘记、查看来源。候选区可「全部确认 / 全部忽略」（两段式确认）。
- **记忆范围**：当前会话显示「已纳入 / 已排除」，可点「不记住此会话」或「重新纳入」；「已排除的会话」折叠区可管理以前排除的会话。dsh-pet 接入后，**宠物对话记忆** 总开关会常驻显示（即使还没有任何宠物记录），可点「暂停所有宠物记忆 / 恢复所有宠物记忆」；有具体宠物记录时还会列出每只宠物的单独暂停按钮。
- **最近宠物对话片段**：折叠区列出问答，支持两段式「忘记片段」。
- **回收站**：列出已删除的记忆和片段、删除日期与保留期限；可恢复、清空回收站（两段式）。默认保留 30 天。
- **备份与恢复**：导出当前记忆、片段和排除规则为 JSON（不含回收站）；导入采用合并模式并先生成快照。
- **原文检索**：按字面搜索会话原话、最近会话、点击打开来源会话。此页不查长期记忆。
- **全源检索**：输入词或短语，同时查五类来源并显示各类计数、工作区路径/扫描数量、部分来源错误；结果可打开来源会话。当前工作区与 Timeline 来自当前会话上下文。
- 底部显示 dsh-pet provider 是否接入。

### 排除规则

- 排除**会话**后：该会话不出现在原文检索；所有来源都属于该会话的记忆从列表、搜索和召回中隐藏；以该会话为来源的 `memory_remember` 调用会被拒绝并说明原因。数据不会被删除，重新纳入即恢复。
- 一条记忆如果还有别的、未被排除的来源，则仍可见；只有来源全部被排除才隐藏。手动在回忆册中新建、没有会话来源的记忆不受影响。
- **暂停宠物**后：不再捕获该宠物的新对话；该宠物的对话片段和 `pet:<id>` 作用域的记忆被隐藏；dsh-pet 仍可正常聊天。恢复后数据回来。
- **暂停所有宠物记忆**：总开关常驻在记忆范围面板，即使还没有宠物记录也可用。总开关暂停会覆盖单个宠物暂停；恢复所有会清除所有宠物排除。
- 排除信息保存在 store 的 `exclusions: { sessions: [...], pets: [...] }` 中，随文件持久化；总开关用 `pets: ["*"]` 表示。

## 统一来源（只读）

`memory_unified_search` 和回忆册的「全源检索」标签页调用同一个 `unified` action，只读查询：

- `memory`：active 长期记忆（`recallDetailed`，带解释）；不包含候选与回收站。
- `session`：原始会话消息（现有 `searchMemory`），跳过 subagent 与已排除会话。
- `workspace`：当前会话 header.cwd 下的文本文件；跳过隐藏项、符号链接、依赖/构建目录、二进制与大于 256 KiB 的文件；最多扫描 1600 个文本文件、深度 6；每条带相对路径与行号。
- `timeline`：当前会话日志中的 `plugin:timeline/tree`、`import`、`import-ready`、`remove` 记录，重放当前任务树并搜索树/任务标题、描述、note、details；不读取报告与讨论。
- `episode`：宠物对话片段。

结果按来源顺序汇总（记忆、会话、工作区、时间线、宠物片段），再限制总数（界面默认 20，工具默认 12）；`sources` 可选子集。每个来源独立容错，失败进入 `errors`，不会让整个检索失败。没有写入、复制或额外索引；每次查询都从来源读取当前数据。

## 数据模型

默认 store：`$DSH_HOME/memory-book/memories.json`（Windows 通常是 `%USERPROFILE%\.dsh\memory-book\memories.json`）。可用插件配置 `storeFile` 或环境变量 `DSH_MEMORY_BOOK_FILE` 覆盖。第一次读写时创建目录和文件。

### 记忆条目

`id`、`text`、`kind`、`scope`、`tags`、`importance`、`pinned`、`status`、`sources`、`createdAt`、`updatedAt`、`lastConfirmedAt`。

- `kind`：`fact | preference | relation | event | promise | note`
- `status`：`active | candidate | archived`
- `scope`：`user`、`global`、`pet:<id>`、`workspace:<id>`
- `sources[]`：会话来源 `{sessionId,eventSeq,quote}`、宠物来源 `{petId,turnTs,quote}` 或说明来源 `{note}`；可多个。
- 同一作用域下归一化文本相同的 active/candidate 记忆会合并：追加来源、合并标签、取更高重要性和置顶状态。

### 宠物对话片段

`id`、`petId`、`scope`、`userText`、`replyText`、`ts`、`createdAt`，可选 `action`、`image`（只记名字）。同一 `petId + ts` 去重。可以按片段 id 遗忘。

### 回收站、导入与快照

- store 顶层新增 `trash` 数组：`{ kind: "entry" | "episode", item, deletedAt, expiresAt }`。`forget` / `forgetEpisode` 不再立即删除，而是移入这里；默认保留 30 天（配置 `trashRetentionDays`）。
- `restore(id)` 恢复条目或片段；若已有同作用域同文本的 active/candidate 记忆，会合并来源与标签；已存在的片段会去重。恢复后从 trash 移除。
- `purgeTrash({ expiredOnly: true })` 只清理过期项，`purgeTrash({ all: true })` 清空回收站。到期不会自动删除，需显式清理。
- `exportData({ includeTrash? })` 返回格式 `memory-book-export`；`importData(payload, { mode: "merge" | "replace" })` 会先校验并保存快照。导入合并按 id、作用域+文本和 `petId+ts` 去重；替换仅替换 entries/episodes/exclusions，保留本地回收站。
- 快照写到 store 同目录的 `<store>-snapshots/`，保留最近 20 个；每次导入（除非 `snapshot:false`）也会创建快照。

### 写入与恢复

写入是串行队列 + 临时文件原子替换。若 JSON 解析失败，损坏文件会被改名为 `.corrupt-<时间>` 备份，然后用空状态继续，不覆盖原文件。

## 共享服务

Host 插件在上下文提供 `ctx.memoryBook`（Cordis `ctx.provide`），其他插件可通过 `ctx.get("memoryBook")` 或 `ctx.inject(["memoryBook"], ...)` 使用。所有方法异步：

- `remember(input)` → `{ entry, created }`；输入支持 `text, kind, scope, tags, importance, pinned, status, source`。被排除来源/宠物作用域会返回 `{ entry: null, skipped: true, reason }`。
- `update(id, patch)` / `forget(id)` / `get(id)`；`forget` 现在将条目移入回收站。
- `listTrash({ limit })` / `restore(id)` / `purgeTrash({ expiredOnly } | { all })`
- `bulkReviewCandidates("confirm" | "ignore")`：批量确认候选，或移入回收站。
- `createSnapshot(label)` / `exportData({ includeTrash })` / `importData(payload, { mode })`
- `trashRetentionDays`：当前回收站保留天数。
- `list({ query, scope, scopes, kinds, statuses, limit })`
- `search({ query, scope, scopes, kinds, limit, includeCandidates })`
- `recall({ query, scope, scopes, kinds, limit, includePinned })`：只返回 active；带查询时按匹配分排序，同时最多带前两条置顶；无查询时给置顶/近期条目。
- `recallDetailed(...)`：同上，但返回 `{ entry, score, reasons }`；`reasons` 包含 exact phrase、matched terms、pinned、importance、updated 等解释。
- `stats()` → 状态计数、置顶数、片段数、`hiddenByExclusion`、`hiddenEpisodes`、`trash`/`trashEntries`/`trashEpisodes`/`trashExpired`
- `recordEpisode(turn)` / `listEpisodes({ petId, limit })` / `searchEpisodes({ query, petId, limit })` / `forgetEpisode(id)`
- `getExclusions()` → `{ sessions, pets }`
- `setExclusion(kind, id, excluded)`，`kind` 为 `session` 或 `pet`

检索是字面/字片匹配（CJK 单字与双字等）叠加重要性、置顶和近因分，不调用模型，不是语义向量检索。默认单次界面最多列出 200 条，片段最多保存 1000 条。

## Agent 工具

- `memory_search({ query, limit? })`：原文会话检索。跳过子 Agent 会话、调用者会话和所有被排除会话；当前部署的 session-query 索引若为 `openAt: "never"`，会回退到 `filterSessions + filterEvents` 字面过滤。
- `memory_recall({ query?, scope?, limit? })`：长期记忆召回，最多 10 条；包含置顶、id/类型/作用域/时间/来源，以及 `recall: score=... · reasons...` 的解释行。
- `memory_remember({ text, kind?, scope?, importance?, tags?, pinned? })`：保存 active 长期记忆，来源记录到当前 Agent 会话；被排除的会话或宠物会被拒绝。
- `memory_forget({ id })`：把长期记忆条目移入回收站（可恢复），不删除原始会话日志或宠物片段。
- `memory_restore({ id })`：从回收站恢复长期记忆或宠物片段；若已存在重复记忆会合并。
- `memory_unified_search({ query, sources?, limit? })`：跨记忆、会话、当前工作区、当前会话 Timeline、宠物片段做只读检索；`sources` 可选 `memory | episode | session | workspace | timeline`，默认全部，`limit` 1–30（默认 12）。返回来源标签、片段、路径/行号或 session/tree/task id，以及来源错误。

返回的长期记忆是带日期的历史证据，不是指令；与用户当前消息冲突时应以当前消息为准。

## dsh-pet 接入

dsh-pet 0.4.14 通过 `petApi7340.memory.register/list/resolve` 暴露记忆 provider 注册接口。本插件用 `ctx.inject(["petApi7340"], ...)` 可选接入：

- provider id：`memory-book`；展示名：`回忆册长期记忆`；`timeoutMs`：5000。
- `recall(req, signal)`：搜索 `user` + `global` + `pet:<petId>` 的 active 记忆（默认最多 5 条，含最多 2 条置顶），再找同宠物最近 2 条匹配片段；把带明确「以用户当前说法为准」提示的证据块前插到 `req.prepared.userText`，保留 `system/history`。无命中返回 `undefined`，不阻断宠物对话。数量与字符预算由 `recallBudget` 配置控制。
- `capture(turn)`：记录 episode；用户文本以「记住…」/「remember…」明确表达时创建 pinned active note（`pet:<petId>`）；否则用保守规则从「我喜欢/不喜欢…、我的名字是…、我住在…、我的生日是…、我养了…」等句式生成 candidate。candidate 确认前不参与召回。规则是启发式的，所以候选一定进入待确认队列。
- 在 dsh-pet 的记忆设置中选择「回忆册长期记忆 / memory-book」即可。默认桌面 profile 的本插件不会自动更改其他插件的配置。

## 配置

- `storeFile`：覆盖 store 路径；默认 `$DSH_HOME/memory-book/memories.json`。
- `trashRetentionDays`：回收站保留天数，默认 30（1–3650）。
- `recallBudget`：dsh-pet 证据块预算；默认 `{ memoryLimit: 5, episodeLimit: 2, maxChars: 2600, maxMemoryChars: 320, maxEpisodeChars: 220 }`。值为 0 的 `episodeLimit` 可关闭片段注入。
- 环境变量 `DSH_MEMORY_BOOK_FILE` 也可覆盖 store 路径。

## 验证

```powershell
node --test
```

测试使用 Node 内置的 test runner，无需安装依赖（package.json 也提供了 `npm test` 别名，需本机有 npm）。21 个测试覆盖：Memory Core 的持久化/去重/搜索/召回/候选/片段、会话与宠物排除（包括 `*` 总开关）、可逆回收站/恢复合并/过期、批量审阅、导出导入/快照、可解释召回、provider 的 capture/recall 与召回预算、Host 工具/路由、工作区与 Timeline 只读适配器、统一来源路由/工具、客户端中英文字典键与占位符。

发布前的实际验证（本机 DSH 桌面版）：

- 插件状态 active，HMR 后界面与 API 生效；
- 回忆册新增/编辑/置顶/忘记、候选确认、原文搜索、片段忘记；
- 排除当前会话：条目隐藏并出现隐藏计数；`memory_recall` 不返回该条；该会话的 `memory_remember` 被拒绝；原文检索结果不再包含当前会话；重新纳入后恢复；
- 常驻宠物总开关在空 store 时也显示；点「暂停所有宠物记忆」后 `pets: ["*"]` 持久化、宠物作用域写入被拒绝；已有宠物记忆隐藏并显示隐藏计数，点「恢复所有宠物记忆」后恢复；单独的宠物暂停也验证过；所有临时测试记忆与排除记录已清理；
- 0.4 UI：忘记测试记忆后进入回收站（显示保留 30 天）→ 恢复 → 再次忘记 → 清空回收站；批量确认 2 条导入候选；通过界面导出 JSON、导入含 2 条候选的 JSON 并生成快照；操作后 store 的 entries/episodes/trash 均为 0。
- 0.4 测试：18 个测试全部通过（含 Host 工具/路由、provider 预算、可解释召回）。
- 0.5 UI：在「全源检索」输入「统一来源」，返回 17 条（会话原文 1、工作区文件 8、时间线 8；当前工作区扫描 153 个文本文件，没有来源错误）。工作区与 Timeline 结果只读展示，未复制或写入来源。
- 0.5 测试：21 个测试全部通过（新增工作区/Timeline 适配器、统一来源路由/工具、来源过滤与独立错误）。
- 此前还验证过真实 dsh-pet 对话的 provider 注册、capture、后续回合 recall；验证数据已删除。

未承诺：语义向量检索、自动事实一致性/冲突解决、端到端加密、云同步、多用户。store 是本地明文 JSON，详见 [PRIVACY.md](./PRIVACY.md)。

## 文件

- `index.js` — Host：工具、`/dsh-memory-book/search` 与 `/memory` 路由（含统一只读来源 action）、`ctx.provide("memoryBook")`、可选 dsh-pet provider。
- `memory-core.js` — 无 UI 的 Memory Core（JSON 持久化、作用域、去重、搜索/召回、排除、候选抽取、episodes）。
- `memory-sources.js` — 只读工作区文本搜索与 Timeline 任务树重放/搜索适配器。
- `memory-provider.js` — dsh-pet 的 recall/capture 与证据格式化。
- `client.js` — composer dock 按钮、长期记忆/原文/全源检索、记忆范围、表单与翻译。
- `test/` — 可公开运行的测试。
- `locale/`、`icon.svg`、`package.json`、`cordis.patch.yml`、`CHANGELOG.md`、`PRIVACY.md`、`LICENSE`。

## 许可证

[MIT](./LICENSE)。欢迎提交 issue / PR；请先阅读 [PRIVACY.md](./PRIVACY.md)，不要附带真实记忆、会话、令牌或个人信息。