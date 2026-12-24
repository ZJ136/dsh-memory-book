# 回忆册 · Memory Book

给 DeepSeek Harness（DSH）用的本地优先共享长期记忆插件。它把长期记忆做成一个可复用的 `memoryBook` 服务，并在输入框下方提供「回忆」面板，同时给 Agent 工具和 dsh-pet 提供记忆能力。

版本 3.7.3，MIT 许可证。已在 DSH 0.4.0-alpha.1 与 dsh-pet 0.4.14 上使用。

GitHub：<https://github.com/ZJ136/dsh-memory-book>

## DSH 陪伴插件套件：可配套使用

本仓库是 **ZJ136 的三个可配套 DSH 插件**之一。三个项目可以独立安装，也可以组合成从桌面陪伴、真实会话到共享长期记忆的完整体验：

| 插件仓库 | 负责什么 | 在配套组合中的关系 |
| --- | --- | --- |
| [dsh-pet-companion](https://github.com/ZJ136/dsh-pet-companion) | 基于上游 dsh-pet 的桌面宠物适配分支：桌宠形象、动作、气泡、语音与桌面 helper | 可选的桌面入口。匹配到同名伴侣时，把文本、图片和碎碎念交给 `dsh-companion` 生成；没有匹配伴侣时保留原生路径。 |
| [dsh-companion](https://github.com/ZJ136/dsh-companion) | 伴侣人格档案、持久化 DSH 会话、可回应碎碎念、图片识图桥接与伴侣面板 | 中间层。提供真实会话、人格和工具，通过回忆册工具保存记忆，并把及时的碎碎念回应固化为关系回忆及待确认候选。 |
| **[dsh-memory-book](https://github.com/ZJ136/dsh-memory-book)（本仓库）** | 本地优先的共享长期记忆、统一只读搜索、候选确认、来源与证据、独立 affect 分区 | 记忆底座。给伴侣会话提供事实/情感工具；继续支持原生桌宠 provider；桌宠的伴侣回合仍保存为片段，但不会重复抽取同一句偏好或“记住…”备注。 |

三者通过 DSH Host 的可选服务协作，不是硬绑定：没有桌宠也可以用伴侣面板；没有回忆册时伴侣仍可聊天，只是不写关系回忆；没有启用 companion 时桌宠保持原生聊天与记忆路径；回忆册也可以单独作为长期记忆插件使用。配套时推荐一起启用本仓库、`dsh-companion` 与 `dsh-pet-companion`，并在桌宠与伴侣中使用相同的档案 id（例如 `main`）。

当前配套验证版本：`dsh-memory-book 3.7.3` + `dsh-companion 0.5.1` + `dsh-pet-companion 0.4.14-companion.8`，运行于 DSH `0.4.0-alpha.1`。配套说明与实现边界见 [桌宠适配说明](https://github.com/ZJ136/dsh-pet-companion/blob/main/dsh-pet/COMPANION-ADAPTER.md) 与 [伴侣 API 契约](https://github.com/ZJ136/dsh-companion/blob/main/docs/API.md)。

[![CI](https://github.com/ZJ136/dsh-memory-book/actions/workflows/ci.yml/badge.svg)](https://github.com/ZJ136/dsh-memory-book/actions/workflows/ci.yml)

## 功能

- **长期记忆**：保存事实、偏好、关系、事件、约定、备注；支持类型、作用域、标签、重要性、置顶、编辑与遗忘。忘记会先进入回收站，可恢复或清空。
- **候选确认**：dsh-pet 中像「我喜欢猫」这样的陈述先进入「待确认」，确认前不参与召回；可以确认、编辑、忽略，或批量确认/忽略。
- **宠物对话片段**：保存 dsh-pet 的问答回合，支持按宠物检索、单独忘记（同样进入回收站）；默认最多 1000 条。
- **记忆范围控制**：把当前会话排除出长期记忆；管理已排除的会话并随时重新纳入；用常驻总开关或按宠物暂停/恢复 dsh-pet 记忆。
- **备份与迁移**：界面可导出 JSON、合并导入；每次导入/替换前自动保存快照；3.6 起旧格式迁移与清空 affect/历史前也会自动保存快照；也可通过服务 API 完整导出或替换。
- **可解释召回**：召回结果带分数与命中原因（精确短语、匹配词、置顶、重要性、时间），并支持可配置的召回预算。
- **统一搜索**：一个「搜索」标签页联合搜索长期记忆、会话原文、当前工作区文本文件、当前会话 Timeline 任务树和宠物片段；结果保留来源标签、路径/行号、时间与可用性，可打开来源会话；不写入任何来源。子代理会话以及 `origin: "side"` 的侧栏/伴侣面板专用线程（例如 dsh-companion 的隐藏日常对话）不会出现在“最近的会话”、会话原文搜索或统一搜索结果里；宠物对话片段仍按最新时间倒序展示最近 8 条。
- **运行优化**：健康检查懒加载并短缓存、只计算一次 stats；统一检索五源并发；工作区/Timeline 短 TTL 缓存；`memory_search`、`memory_recall` 与旧 raw `/search` 路由也遵守 Memory Hub 读取策略；3.6 缓存每条记忆的搜索文本并复用查询归一化。
- **证据与溯源**：记忆可带脱敏、去重的 `evidence`（会话/事件、工作区路径/行号、Timeline 任务、片段、外部来源、记忆引用）；卡片可展开查看，`memory_provenance` / `provenance` action 返回解析结果；整合候选继承原证据并引用原记忆。
- **待处理工作台**：长期记忆页显示「待处理工作台（N）」，汇总待确认候选、潜在冲突、过期回收站和陈旧未归档记忆，可刷新、查看冲突、清理过期回收站或归档陈旧记忆。
- **搜索存为候选**：统一搜索每条结果可「存为候选」；保存的是待确认候选，包含来源片段和证据，重复保存会去重合并，不会自动生效。
- **确认前冲突提示**：单条或批量确认候选后检查并返回 `conflictWarnings`；界面打开冲突面板提示，不阻止确认也不自动合并。
- **来源级反馈**：统一搜索结果可按来源记录有帮助/没帮助；`memory_source_feedback` 工具或结果面板记录，计数进入健康统计，并让有帮助的来源在后续轮询顺序中略微靠前。
- **独立情感分区（2.1）**：独立 `affect` 分区（3.5 起存于单独 affect 文件）与 entries 完全分离；角色/智能体可按 owner（可带 session）给记忆或角色/会话写 `salience`、tags、备注与可选过期时间。它不改写记忆的 importance/pinned/status，也不进入召回、冲突、工作台或记忆统计；忘记记忆会级联清理对应标记。UI 的「情感分区」可查看、移除标记与两段式清空。
- **智能体接入准备（3.0）**：独立 `ctx.memoryAffect` 服务（`./affect` 导出）提供 owner 作用域的 `mark/list/getContext/forgetOwn/clearOwn/pruneExpired/summary`。新增 `memory_affect_get`、`memory_affect_mark`、`memory_affect_forget` 工具：owner 与 session 由运行时当前 agent preset（live Session 的 `agentPresets` 投影，回退 `header.agentPreset`）+ sessionId 派生，不接受 owner 参数，不能读写/清除其他 owner 或会话。每个 owner 的 active affect 有 `maxAffectPerOwner` 配额（默认 200），过期标记可显式清理。dsh-pet 接入仍留待后续。
- **冲突与整合**：启发式检查同作用域同类型 active 记忆的相反表述、数值不同、近似重复、主题重叠；可生成待确认的整合候选，确认后原记忆移入回收站（可恢复）。
- **隐私与生命周期**：高置信度敏感令牌在写入、编辑、宠物片段、来源引用和旧数据加载时自动脱敏；可清理过期回收站，并把过久未更新的未置顶 active 记忆归档（默认 180 天，可配置 `staleAfterDays`）。
- **可选混合召回**：`recallHybrid` 接受 `queryVector`、`vectors` 或异步 `embed(text)` 回调，将词法分与向量余弦加权；无向量或嵌入失败时回退词法。
- **Memory Hub 路由**：`ctx.memoryHub` 支持注册外部只读 provider；内置记忆/片段/会话/工作区/Timeline 与外部 provider 统一路由、独立容错和轮询交错。`agentPolicies` 可按默认、`preset:<name>`、`session:<id>` 限制可读来源、结果上限或完全关闭；统一检索、`memory_search`、`memory_recall` 都执行同一策略。
- **健康与反馈**：记忆面板显示存储大小、计数、快照数、provider 注册表、记忆反馈与来源级反馈合计；卡片可标记「有帮助 / 没帮助」，小幅影响后续召回，并可由 `memory_feedback` 记录。
- **Agent 工具**：`memory_search`（原文）、`memory_recall`、`memory_remember`、`memory_forget`（进入回收站）、`memory_restore`（恢复）、`memory_unified_search`（全源只读检索）、`memory_find_conflicts`、`memory_consolidate`、`memory_lifecycle`、`memory_feedback`、`memory_provenance`、`memory_source_feedback`、`memory_agent_context`（接入自检）。
- **dsh-pet 只读 affect 试点（3.1）**：开启 `recallBudget.affectLimit` 后，宠物 provider 只读取自己的 `pet:<petId>` affect，对本次已召回的 memory 目标附加独立的「宠物自己的情感标记」块；默认关闭，不改变事实召回顺序/内容；暂停宠物时不注入也不接受新 affect 写入。
- **dsh-pet 人格与手动桥接（3.2）**：只读读取 dsh-pet 用户配置里的宠物名和人格正文（实例级 `whisperPrompt` 优先，否则条目级），在情感分区展示只读人格卡；新增 `petProfiles` 与 `markPetAffect` action 及情感分区手动表单，让用户为宠物选择目标记忆并写入 `pet:<petId>` affect。原生宠物主动写入仍要等 dsh-pet 侧钩子。
- **情感来源、筛选与人格目标（3.3）**：affect 记录增加 `createdBy` / `updatedBy` / `revision`，分别来自 Agent 工具、Host API 或手动表单；情感分区可按 owner 筛选、显示来源/修订徽章，并在 dsh-pet 人格卡显示当前 affect 注入开关与预算。手动宠物表单可用于记忆或宠物自己的 persona 目标；provider 可把 owner 匹配的 persona-target affect 作为独立情感块注入（即使本轮没有召回事实记忆）。
- **审计、预览与默认人格（3.4）**：affect 增加 append-only `affectHistory`（最近 500 条事件，不记录备注正文），情感分区显示最近变更；可只读预览宠物将看到的事实/情感块；手动表单可编辑已有 pet affect；dsh-pet 人格读取补上包内默认人格回落（实例 > 条目 > 默认 > 未设置）。
- **存储拆分、限流与历史清理（3.5）**：affect/affectHistory 写入独立的同目录 `<store>-affect.json`（主文件不再含 affect；旧合并 store 只读仍正常，首次写入前先保存 `pre-migration` 快照再迁移写回）；每 owner 每分钟写入限流，`affectPolicies` 可按 default/preset/session 限制 affect 工具读写；`maxAffectHistory` 可配置，并提供两段式「清空变更历史」。
- **智能体创建与接入准备（3.7）**：新增只读 Host action `agentOnboarding`（preset 列表、owner、合并后的 `agentPolicies`/`affectPolicies`、warnings）和 `memory_agent_context` 工具（智能体自检当前 preset/owner/策略/计数）；新增 [`docs/AGENT_ONBOARDING.md`](./docs/AGENT_ONBOARDING.md) 与可复制的 [`templates/memory-agent-preset`](./templates/memory-agent-preset) 预设模板（含 Memory Book 工具白名单与 persona 记忆使用约定）。修复会话在创建后切换 preset 时 owner/策略仍读旧 header 的问题：现在优先使用 live Session 的 `agentPresets.presetForSession` 投影。`pre-migration` 快照改为在任何首次写入改动前捕获旧状态。
- **并发安全、恢复快照与性能（3.6）**：同一 store 可由多个 DSH 实例共享；写操作使用跨进程锁文件、心跳与过期锁回收，写前检测磁盘签名变化并重新加载，避免后写覆盖先写；读操作不加锁但刷新外部变更。迁移、清空 affect、清空历史、导入前自动保存快照；损坏的 affect 文件单独备份不影响记忆。词法搜索缓存每条记忆的搜索文本并复用查询归一化，4000 条合成数据上 list/recall 延迟约降为原来的 1/3–1/4。新增 GitHub Actions CI 与 tag 自动 GitHub Release。
- **dsh-pet provider**：注册 id 为 `memory-book`、名称为「回忆册长期记忆」的可选 provider。
- **纯本地**：无网络请求、无遥测；默认存储为 `$DSH_HOME/memory-book/memories.json`。

## 安装

从本地目录安装：

1. 克隆本仓库到任意目录。
2. 在 DSH 的 **Plugins / 插件** 页面选择 **Add plugin / 添加插件**，选中这个文件夹（含 `package.json` 的目录）。
3. 在插件列表中启用「回忆册 / Memory Book」。

或在有 `plugin_manager` 的会话里以包目录的绝对路径调用 `install_bundle`。包名使用 DSH 本地 bundle 惯例的 `@local/dsh-memory-book`；它通过本地目录安装，不需要 npm 发布。重启 DSH 后仍保留安装。

要求 DSH `^0.4.0-alpha.1`（3.7.1 的兼容性声明；0.3.0-rc.4 上的最后一版是 3.7.0）。dsh-pet 是可选的：没装时插件仍可独立工作。

## 使用

点击输入框下方的「回忆」：

- **长期记忆**（默认标签页）：显示「生效 / 待确认 / 置顶 / 回收站」统计、待处理工作台与「记一条」按钮；卡片展示类型、作用域、置顶、日期、正文与来源，并可展开「证据 / 溯源」查看引用；支持置顶/取消置顶、编辑、两段式忘记、查看来源。候选区可「全部确认 / 全部忽略」（两段式确认），确认后会显示潜在冲突提示。
- **记忆范围**：当前会话显示「已纳入 / 已排除」，可点「不记住此会话」或「重新纳入」；「已排除的会话」折叠区可管理以前排除的会话。dsh-pet 接入后，**宠物对话记忆** 总开关会常驻显示（即使还没有任何宠物记录），可点「暂停所有宠物记忆 / 恢复所有宠物记忆」；有具体宠物记录时还会列出每只宠物的单独暂停按钮。
- **最近宠物对话片段**：折叠区列出问答，支持两段式「忘记片段」。
- **回收站**：列出已删除的记忆和片段、删除日期与保留期限；可恢复、清空回收站（两段式）。默认保留 30 天。
- **备份与恢复**：导出当前记忆、片段和排除规则为 JSON（不含回收站）；导入采用合并模式并先生成快照。
- **搜索**：输入词或短语，同时查长期记忆、会话原文、当前工作区、当前会话 Timeline 与宠物片段；显示各类计数、工作区路径/扫描数量、部分来源错误，结果可「存为候选」或打开来源会话。原来的「原文检索」与「全源检索」已合并到这里。
- **冲突与整合**：长期记忆折叠区可「检查潜在冲突」，显示类型、相似度、涉及条目与建议文本；点「生成整合候选」后候选进入待确认。确认候选时原条目才移入回收站，不会自动覆盖。
- **待处理工作台**：长期记忆顶部的折叠区显示候选、冲突、过期回收站、陈旧未归档计数，以及「查看冲突」「清理过期回收站」「归档陈旧记忆」「刷新待处理」操作。
- **健康概览**：折叠区展开时按需刷新，显示 store 路径/大小、生效/候选/归档/片段/回收站计数、快照数、内置/外部 provider、记忆反馈与来源级反馈合计。
- **召回反馈**：生效记忆卡片的「有帮助 / 没帮助」按钮（或 `memory_feedback`）记录反馈；有帮助会小幅提升、没帮助会小幅降低后续排序，不会改写文本。
- **来源反馈**：在「搜索」结果下方的「来源反馈」折叠区按来源点「有帮助 / 没帮助」；记录会写入本地并进入健康统计，有帮助的来源在后续统一搜索中略靠前。
- **情感分区**：回忆册顶部有并列的第三个标签「情感分区」，不是长期记忆里的折叠区。它显示 owner、角色优先级（`salience`）、标签、备注、目标记忆预览与有效期；可移除单条标记，或两段式清空全部分区；若有已过期标记会出现「清理 N 条过期标记」。这里的「角色优先级」不是记忆 `importance`，不会改变召回、冲突、工作台或统计。智能体可通过 `memory_affect_get/mark/forget` 读写自己的分区（owner/session 自动派生）。
- 底部显示 dsh-pet provider 是否接入。

### 排除规则

- 排除**会话**后：该会话不出现在统一搜索的会话来源；所有来源都属于该会话的记忆从列表、搜索和召回中隐藏；以该会话为来源的 `memory_remember` 调用会被拒绝并说明原因。数据不会被删除，重新纳入即恢复。
- 一条记忆如果还有别的、未被排除的来源，则仍可见；只有来源全部被排除才隐藏。手动在回忆册中新建、没有会话来源的记忆不受影响。
- **暂停宠物**后：不再捕获该宠物的新对话；该宠物的对话片段和 `pet:<id>` 作用域的记忆被隐藏；dsh-pet 仍可正常聊天。恢复后数据回来。
- **暂停所有宠物记忆**：总开关常驻在记忆范围面板，即使还没有宠物记录也可用。总开关暂停会覆盖单个宠物暂停；恢复所有会清除所有宠物排除。
- 排除信息保存在 store 的 `exclusions: { sessions: [...], pets: [...] }` 中，随文件持久化；总开关用 `pets: ["*"]` 表示。

## 统一搜索（只读）

`memory_unified_search` 和回忆册的「搜索」标签页调用同一个 `unified` action，只读查询：

- `memory`：active 长期记忆（`recallDetailed`，带解释）；不包含候选与回收站。
- `session`：原始会话消息（现有 `searchMemory`），跳过 subagent 与已排除会话。
- `workspace`：当前会话 header.cwd 下的文本文件；跳过隐藏项、符号链接、依赖/构建目录、二进制与大于 256 KiB 的文件；最多扫描 1600 个文本文件、深度 6；每条带相对路径与行号。
- `timeline`：当前会话日志中的 `plugin:timeline/tree`、`import`、`import-ready`、`remove` 记录，重放当前任务树并搜索树/任务标题、描述、note、details；不读取报告与讨论。
- `episode`：宠物对话片段。

结果按来源顺序汇总（记忆、会话、工作区、时间线、宠物片段），再限制总数（界面默认 20，工具默认 12）；`sources` 可选子集。每个来源独立容错，失败进入 `errors`，不会让整个检索失败。没有写入、复制或额外索引；每次查询都从来源读取当前数据。

## 隐私、冲突与生命周期（0.6）

- **敏感数据脱敏**：`remember`、`update`、`recordEpisode`、`source.quote/note` 及加载旧 store 时，检测私钥块、Bearer/Authorization、`sk-`/`ghp_`/`xox`/AWS key、JWT、`password=`/`token=` 等赋值与中文密码句，替换为 `[REDACTED]`；`scanSensitive` / `redactSensitive` 可单独调用。`remember` 返回 `redacted: true`，界面会提示已脱敏。
- **冲突检测**：`detectConflicts()` 对同 scope、同 kind 的 active 记忆做保守启发式比较；类型 `opposite`、`different_value`、`near_duplicate`、`overlap`，返回建议文本和稳定 proposal id。仅提供审阅线索，不是事实裁决。
- **整合候选**：`createConsolidationCandidate(entryIds, { text?, kind?, importance?, tags? })` 合并来源/标签并创建 `status:"candidate"` 的条目，带 `consolidates` 原 id。确认该候选（`update(..., { status:"active" })` 或批量确认）时才把原条目移入回收站；可恢复。
- **生命周期**：`applyLifecycle({ archiveDays?, purgeExpiredTrash? })` 清理过期回收站，并把未置顶、超过 archiveDays 未更新的 active 记忆设为 archived（保留数据、不再召回）。默认 archiveDays 来自 `staleAfterDays`（180）；0 关闭归档。
- **可选混合召回**：`recallHybrid({ query, queryVector?, vectors?, embed?, vectorWeight?, limit? })`。词法分归一化后与余弦相似度按 `vectorWeight`（默认 0.35）加权；向量只用于本次调用，不持久化。没有向量或 embed 抛错时回退词法，并在结果带 `embeddingError`。

## Memory Hub 与读取策略（1.0）

- Host 提供 `ctx.memoryHub`：`registerProvider(def)`（返回 disposer）、`unregisterProvider(id)`、`listProviders()`、`policyFor(meta)`、`search(payload, meta)`。provider id 必须匹配 `[a-z][a-z0-9_-]{0,39}`；五个内置 source id 保留。
- 外部 provider 的 `recall(query, { sessionId, agentPreset, limit, signal })` 返回条目数组或 `{ items }`；条目规范化为 `{ source, id, title, snippet, time, score, meta, sessionId? }`。失败进入 `errors`，不会拖垮其他 provider。
- `agentPolicies` 为平铺对象：`default`、`preset:<agentPreset>`、`session:<sessionId>` 依次合并，后者覆盖 `sources`、`maxResults`、`enabled`。`sources` 是白名单交集，`maxResults` 为 1–30，`enabled:false` 返回空结果。agent preset 优先来自 live Session 的 `agentPresets.presetForSession(session)` 投影（会话中途切换 preset 也正确），回退 session header；无法取得时只用 default/session。
- 路由按 provider 轮询交错（round-robin），避免小结果上限被单一来源占满。UI 的 `unified` action、`memory_unified_search`，以及 `memory_search`/`memory_recall` 工具和带 sessionId 的旧 raw `/search` 路由都执行同一套读取策略（后三者按各自的 session 来源或 memory 来源检查，并应用 `maxResults` 上限）。
- 完整接入说明、provider 契约和示例见 [docs/PROVIDER_SDK.md](./docs/PROVIDER_SDK.md)。

## 数据模型

默认 store：`$DSH_HOME/memory-book/memories.json`（Windows 通常是 `%USERPROFILE%\.dsh\memory-book\memories.json`）。可用插件配置 `storeFile` 或环境变量 `DSH_MEMORY_BOOK_FILE` 覆盖。第一次读写时创建目录和文件。

### 记忆条目

`id`、`text`、`kind`、`scope`、`tags`、`importance`、`pinned`、`status`、`sources`、`evidence`、`createdAt`、`updatedAt`、`lastConfirmedAt`；可选 `consolidates`（整合来源 id）、`archivedAt`、`consolidatedAt`。敏感文本与证据文本写入前会被脱敏。

- `kind`：`fact | preference | relation | event | promise | note`
- `status`：`active | candidate | archived`
- `scope`：`user`、`global`、`pet:<id>`、`workspace:<id>`
- `sources[]`：会话来源 `{sessionId,eventSeq,quote}`、宠物来源 `{petId,turnTs,quote}` 或说明来源 `{note}`；可多个。
- `evidence[]`：可审阅的证据引用，最多 16 条，按内容去重。常用字段 `source`（如 session/workspace/timeline/episode/memory/provider id）与 `refId/title/quote/sessionId/eventSeq/path/line/treeId/taskId/petId/time/note`；所有文本字段写入前会脱敏。`memory_provenance` / `provenance` action 会把 `source:"memory"` 的引用和 `consolidates` 解析为当前或回收站中的原记忆；整合候选继承原证据并引用每个原记忆。
- 同一作用域下归一化文本相同的 active/candidate 记忆会合并：追加来源、合并证据、合并标签、取更高重要性和置顶状态。

### 宠物对话片段

`id`、`petId`、`scope`、`userText`、`replyText`、`ts`、`createdAt`，可选 `action`、`image`（只记名字）。同一 `petId + ts` 去重。可以按片段 id 遗忘。

### 回收站、导入与快照

- store 顶层新增 `trash` 数组：`{ kind: "entry" | "episode", item, deletedAt, expiresAt }`。`forget` / `forgetEpisode` 不再立即删除，而是移入这里；默认保留 30 天（配置 `trashRetentionDays`）。
- `restore(id)` 恢复条目或片段；若已有同作用域同文本的 active/candidate 记忆，会合并来源与标签；已存在的片段会去重。恢复后从 trash 移除。
- `purgeTrash({ expiredOnly: true })` 只清理过期项，`purgeTrash({ all: true })` 清空回收站。到期不会自动删除，需显式清理。
- `exportData({ includeTrash? })` 返回格式 `memory-book-export`；`importData(payload, { mode: "merge" | "replace" })` 会先校验并保存快照。导入合并按 id、作用域+文本和 `petId+ts` 去重，来源反馈计数相加；替换 entries/episodes/exclusions/sourceFeedback/affect，保留本地回收站。affect 单独导入，替换时恢复、合并时只补充不重复的记录。
- 快照写到 store 同目录的 `<store>-snapshots/`，保留最近 20 个；每次导入（除非 `snapshot:false`）也会创建快照。3.6 起旧合并 store 的首次写入迁移、`clearAffect` 与 `clearAffectHistory` 也会先自动保存快照，并在返回值中给出 `snapshotPath`；无变化的清空不创建快照。快照包含完整状态（entries/episodes/trash/affect/affectHistory）。
- store 顶层 `sourceFeedback` 是按来源聚合的 `{ helpful, notHelpful, lastAt }` 本地计数（最多 64 个来源，计数上限 1000）。导出会包含它，导入按替换或合并处理；有帮助/没帮助反馈不写回原始来源。

### 情感分区（affect，与记忆隔离）

- affect 记录与 affectHistory 存在同目录的独立 `<store>-affect.json`（默认 `memories-affect.json`），与 `entries` 完全分开；主 store 不再写 affect 字段。记录字段：`id`（`aff_` 前缀）、`owner`（角色/智能体 id，允许字母数字和 `_.:-`，可含 `persona:` 前缀）、可选 `sessionId`、`targetType`（`memory | persona | session`）、可选 `targetId`、`salience`（1–5 的角色优先级，不是记忆 `importance`）、`tags`（最多 8 个，脱敏）、可选 `note`（脱敏、最多 500 字符）、`createdAt`、`updatedAt`、可选 `expiresAt`，以及来源与修订字段 `createdBy`、`updatedBy`、`revision`（新记录 revision=1，每次更新 +1；旧记录缺省仍可读）。
- 相同 `owner + sessionId + targetType + targetId` 重复写入会更新同一条标记（upsert）；`memory` 目标必须存在且未被排除。过期记录默认不出现在列表中。每个 owner 的未过期记录受 `maxAffectPerOwner` 限制（默认 200；更新已有记录不额外占额），全局最多 1000 条；`clearAffect({ expiredOnly: true })` 可清理过期标记。
- 每个 owner 还受 `maxAffectWritesPerMinute` 滚动限流（默认 60，设为 0 关闭）；只统计成功写入，计数保存在进程内，重启重置。`memory_affect_get/mark/forget` 受 `affectPolicies` 控制：`default` / `preset:<name>` / `session:<id>` 按 default → preset → session 合并，`read`/`write` 或 `enabled` 开关；Host 与 core 等可信调用不受该工具策略限制。
- affect **不参与** `list/search/recall/recallDetailed/recallHybrid/detectConflicts/createConsolidationCandidate/applyLifecycle`、工作台或 `stats()`；`health.affect` 单独给出 `{ total, active, expired, byOwner }`。
- 记忆被 `forget`、批量忽略、回收站清理或整合候选确认退休原记忆时，指向它的 affect 标记会级联删除；恢复原记忆不会恢复旧标记。排除会话会清除绑定该会话的 affect 标记，重新纳入不会恢复。
- `ctx.memoryAffect` 是面向智能体的独立服务；核心仍提供 `markAffect/listAffect/forgetAffect/clearAffect/getAffectHistory`，`clearAffect` 必须带过滤条件、`expiredOnly:true` 或 `all:true`。
- 独立 affect store 的 `affectHistory: []` 默认最多保留 500 条 append-only 事件（created/updated/forgotten/cleared/cascade/imported），记录来源、目标、修订与移除数量，不保存备注正文；`maxAffectHistory` 可配置（0 关闭记录）。`getAffectHistory({limit?})` / Host `affectHistory` 只读返回，随导出导入往返；`clearAffectHistory({before?})` / Host `clearAffectHistory` 与 UI「清空变更历史」可清理（本身不新增事件）。
- 只读注入预览：`previewPetRecall(core, petId, query, {recallBudget})` 与 Host `petAffectPreview` 复用 provider 组装事实/情感块；情感分区「预览宠物将看到的内容」可输入查询查看结果，不写入任何数据。

### 写入与恢复

写入是进程内串行队列 + 临时文件原子替换。需要写入的操作会在跨进程锁文件 `<store>.lock` 上排队：持锁期间用心跳更新锁时间，默认等待 15 秒仍拿不到锁时抛 `STORE_BUSY`；心跳停止超过 30 秒视为崩溃残留并回收。只读操作不加锁，但会比对内存/磁盘签名并重新加载外部写入。若 JSON 解析失败，损坏文件会被改名为 `.corrupt-<时间>` 备份，然后用空状态继续，不覆盖原文件。

## 共享服务

Host 插件在上下文提供 `ctx.memoryBook`（Cordis `ctx.provide`），其他插件可通过 `ctx.get("memoryBook")` 或 `ctx.inject(["memoryBook"], ...)` 使用。所有方法异步：

- `remember(input)` → `{ entry, created, redacted? }`；输入支持 `text, kind, scope, tags, importance, pinned, status, source, evidence`。被排除来源/宠物作用域会返回 `{ entry: null, skipped: true, reason }`。敏感令牌与证据文本会自动脱敏。
- `update(id, patch)` / `forget(id)` / `get(id)`；`forget` 现在将条目移入回收站。
- `listTrash({ limit })` / `restore(id)` / `purgeTrash({ expiredOnly } | { all })`
- `bulkReviewCandidates("confirm" | "ignore")`：批量确认候选，或移入回收站。
- `createSnapshot(label)` / `exportData({ includeTrash })` / `importData(payload, { mode })`
- `trashRetentionDays`：当前回收站保留天数。
- `list({ query, scope, scopes, kinds, statuses, limit })`
- `search({ query, scope, scopes, kinds, limit, includeCandidates })`
- `recall({ query, scope, scopes, kinds, limit, includePinned })`：只返回 active；带查询时按匹配分排序，同时最多带前两条置顶；无查询时给置顶/近期条目。
- `recallDetailed(...)`：同上，但返回 `{ entry, score, reasons }`；`reasons` 包含 exact phrase、matched terms、pinned、importance、updated 等解释。
- `recallHybrid({ query, queryVector?, vectors?, embed?, vectorWeight?, limit?, minVectorSimilarity? })`：可选向量召回；返回带 `lexicalScore`、`vectorScore`、`hybrid` 的结果，缺向量/embed 失败回退词法。
- `detectConflicts({ limit?, includeArchived? })` → `{ proposals, scanned, generatedAt }`；`createConsolidationCandidate(entryIds, { text?, kind?, importance?, tags? })` → `{ entry, created, reused? }`；`applyLifecycle({ archiveDays?, purgeExpiredTrash? })` → 清理/归档计数。
- `recordFeedback(id, "helpful" | "not_helpful")`：记录召回反馈；`stats()` 增加 `feedbackHelpful` / `feedbackNotHelpful`，后续召回带小幅加权。
- `recordSourceFeedback(source, "helpful" | "not_helpful")` / `getSourceFeedback()`：记录或读取来源级反馈聚合；`stats().sourceFeedback` 与 `sourceFeedbackHelpful` / `sourceFeedbackNotHelpful` 提供合计。Memory Hub 用该映射对轮询顺序做轻微调整。
- `getProvenance(id)` → `{ entry, evidence, sources, consolidates, generatedAt }`；证据和整合原记忆会解析为当前状态、`trash` 或 `missing`。
- `markAffect({ owner, sessionId?, targetType?, targetId?, salience?, tags?, note?, expiresAt? })`：在一个独立分区写入/更新情感标记；返回 `{ record, created }`。`targetType` 默认是 `memory`（有 targetId 时）或 `persona`；`memory` 目标必须存在且未被排除。
- `listAffect({ owner?, sessionId?, targetType?, targetId?, includeExpired? })`：只返回 affect 记录；默认省略过期记录，并按 salience 降序。
- `forgetAffect(id)` / `clearAffect({ ...filter } | { all: true })` / `getAffectSummary()`：移除、清空或统计 affect 分区；不会读写 entries/stats/召回。
- `stats()` → 状态计数、置顶数、片段数、`hiddenByExclusion`、`hiddenEpisodes`、`trash`/`trashEntries`/`trashEpisodes`/`trashExpired`、记忆与来源反馈合计及 `sourceFeedback`；归档数量在 `archived`。
- `ctx.memoryHub`：外部 provider 注册、来源路由与 `agentPolicies` 读取策略（见 [docs/PROVIDER_SDK.md](./docs/PROVIDER_SDK.md)）。
- `ctx.memoryAffect`：独立 affect 服务（`mark` / `list` / `getContext` / `forgetOwn` / `clearOwn` / `pruneExpired` / `summary`）。`list` 必须带 owner；`getContext({ owner, sessionId })` 只返回该 owner 的当前会话记录及 owner-wide persona 标记；`forgetOwn`/`clearOwn` 不能越过 owner 或当前会话。
- `recordEpisode(turn)` / `listEpisodes({ petId, limit })` / `searchEpisodes({ query, petId, limit })` / `forgetEpisode(id)`
- `getExclusions()` → `{ sessions, pets }`
- `setExclusion(kind, id, excluded)`，`kind` 为 `session` 或 `pet`

默认检索是字面/字片匹配（CJK 单字与双字等）叠加重要性、置顶和近因分，不调用模型，不是内置语义向量检索。`recallHybrid` 可选接入调用方的 embed/vector 并按权重融合余弦相似度；本插件不保存向量、不附带模型。默认单次界面最多列出 200 条，片段最多保存 1000 条。

## Agent 工具

- `memory_search({ query, limit? })`：原文会话检索。跳过子 Agent 会话、调用者会话和所有被排除会话；当前部署的 session-query 索引若为 `openAt: "never"`，会回退到 `filterSessions + filterEvents` 字面过滤。执行 Memory Hub 的 `session` 来源策略（被禁用/未列入白名单时返回 blocked 说明，并按 `maxResults` 截断）。
- `memory_recall({ query?, scope?, limit? })`：长期记忆召回，最多 10 条；包含置顶、id/类型/作用域/时间/来源，以及 `recall: score=... · reasons...` 的解释行。执行 Memory Hub 的 `memory` 来源策略与 `maxResults`。
- `memory_remember({ text, kind?, scope?, importance?, tags?, pinned? })`：保存 active 长期记忆，来源记录到当前 Agent 会话；被排除的会话或宠物会被拒绝。
- `memory_forget({ id })`：把长期记忆条目移入回收站（可恢复），不删除原始会话日志或宠物片段。
- `memory_restore({ id })`：从回收站恢复长期记忆或宠物片段；若已存在重复记忆会合并。
- `memory_unified_search({ query, sources?, limit? })`：跨记忆、会话、当前工作区、当前会话 Timeline、宠物片段做只读检索；`sources` 可选 `memory | episode | session | workspace | timeline`，默认全部，`limit` 1–30（默认 12）。返回来源标签、片段、路径/行号或 session/tree/task id，以及来源错误。受 Memory Hub 的完整来源白名单与 `maxResults` 约束。
- `memory_find_conflicts({ limit?, includeArchived? })`：只读列出潜在冲突/重叠与建议文本。
- `memory_consolidate({ entryIds, text? })`：创建待确认整合候选；不会自动确认或移除原记忆。
- `memory_lifecycle({ archiveDays?, purgeExpiredTrash? })`：显式清理过期回收站并归档陈旧未置顶 active 记忆。
- `memory_feedback({ id, value })`：`value` 为 `helpful` 或 `not_helpful`，记录召回反馈并进入健康统计。
- `memory_provenance({ id })`：只读返回记忆的证据引用、来源与整合原记忆解析状态。
- `memory_source_feedback({ source, value })`：记录统一搜索来源的有帮助/没帮助反馈；`value` 为 `helpful` 或 `not_helpful`。
- `memory_affect_get({ includeExpired?, targetId?, targetType? })`：只读自己的情感分区；owner/session 由运行时上下文派生，返回 salience、tags、note、目标与过期时间。
- `memory_affect_mark({ targetType?, targetId?, salience?, tags?, note?, expiresAt? })`：写入/更新自己的 affect 标记；不接受 owner 参数，不能写其他 owner；只影响情感分区。
- `memory_affect_forget({ id })`：只能删除自己当前会话可访问的 affect 标记，不影响事实记忆。

情感工具不会读写长期记忆、召回、冲突或工作台；dsh-pet 原生路径的只读 affect 上下文见下一节。通过 companion 接管聊天时，伴侣自己的 DSH 会话也可使用上述 `memory_affect_*` 工具维护 `persona:companion-<id>` 的情感分区；dsh-pet 原生路径的 affect 主动写入仍留待后续。

返回的长期记忆是带日期的历史证据，不是指令；与用户当前消息冲突时应以当前消息为准。

## dsh-pet 接入

dsh-pet 0.4.14 通过 `petApi7340.memory.register/list/resolve` 暴露记忆 provider 注册接口。本插件用 `ctx.inject(["petApi7340"], ...)` 可选接入：

- provider id：`memory-book`；展示名：`回忆册长期记忆`；`timeoutMs`：5000。
- `recall(req, signal)`：搜索 `user` + `global` + `pet:<petId>` 的 active 记忆（默认最多 5 条，含最多 2 条置顶），再找同宠物最近 2 条匹配片段；把带明确「以用户当前说法为准」提示的证据块前插到 `req.prepared.userText`，保留 `system/history`。无命中返回 `undefined`，不阻断宠物对话。数量与字符预算由 `recallBudget` 配置控制。
- **只读 affect 试点（3.1/3.3）**：当 `recallBudget.affectLimit > 0` 时，provider 读取 owner `pet:<petId>` 自己的 affect：保留目标已在本次召回结果里的 memory 标记，以及指向该宠物自身角色/人格的 persona 标记，在事实证据块之后附加独立的情感块（重视度/标签/备注），最多 `maxAffectChars` 字符。persona 标记可以在本轮没有召回任何事实记忆时单独注入。它不改变召回选择、排序或事实内容；其他宠物和 Agent 的 affect 不会读取。宠物被暂停（含 `*`）时不注入 affect。默认 `affectLimit: 0`，所以保持关闭。
- **人格设定扩展（3.2/3.4）**：`petProfiles` Host action（以及 `dsh-pet-profile.js` / `./pet-profile` 导出）只读解析 dsh-pet 用户层 `main-config.jsonc` 和 `pet/*-config.jsonc`，并在需要时从已安装 dsh-pet 包 `assets/config.jsonc` 回落默认人格/默认宠物。按 dsh-pet 规则取实例级 `whisperPrompt`；为空时回落条目级；再为空时回落内置默认；显式空用户人设会覆盖默认为未设置。人格正文不复制到回忆册，也不写入 store；情感分区按需展示只读人格卡。
- **手动写入桥接（3.2/3.4）**：dsh-pet 0.4.14 的 `ChatMemoryProvider` 仍只有 `recall/capture/generate`，没有原生 affect 写入钩子；本版不自动推断情绪。情感分区手动表单和 Host action `markPetAffect` 支持显式选择宠物与目标类型 `memory` 或 `persona`，以该宠物自己的 `pet:<petId>` owner 写入，立即受配额、暂停与过期规则约束。手动表单包含 `warm` 等标签、备注、当前 affect 注入状态；已有 pet 标记有「编辑标记」按钮会回填表单。写入标记的来源显示为「手动」。原生宠物主动写入仍要等 dsh-pet 侧扩展。
- `capture(turn)`：记录 episode；用户文本以「记住…」/「remember…」明确表达时创建 pinned active note（`pet:<petId>`）；否则用保守规则从「我喜欢/不喜欢…、我的名字是…、我住在…、我的生日是…、我养了…」等句式生成 candidate。candidate 确认前不参与召回。规则是启发式的，所以候选一定进入待确认队列。
- 与 companion 接管协调（3.7.2）：当 dsh-pet 标明这一轮由 dsh-companion 生成且语义记忆已由伴侣管理（内部可选提示 `companionManagedMemory: true`）时，本 provider 只记录 episode，不再从同一段文字重复生成候选或显式记忆。原生桌宠回合与未带该提示的调用保持原行为。
- 在 dsh-pet 的记忆设置中选择「回忆册长期记忆 / memory-book」即可。默认桌面 profile 的本插件不会自动更改其他插件的配置。

## 配置

- `storeFile`：覆盖 store 路径；默认 `$DSH_HOME/memory-book/memories.json`。
- `trashRetentionDays`：回收站保留天数，默认 30（1–3650）。
- `staleAfterDays`：`applyLifecycle` 默认归档阈值，默认 180 天；0 关闭归档。只有显式调用维护时才执行，不自动删除/归档。
- `maxAffectPerOwner`：每个 owner 的未过期 affect 标记上限，默认 200（1–1000）；更新已有记录不占新额度，全局仍最多 1000 条。
- `maxAffectWritesPerMinute`：每 owner 每分钟成功 affect 写入上限，默认 60（0 关闭）；超限返回 `AFFECT_RATE_LIMIT`，进程内滚动窗口。
- `maxAffectHistory`：affect 审计事件上限，默认 500（0 关闭记录，最大 5000）；生效于写入、加载和导入合并。
- `lockTimeoutMs`：等待跨进程 store 锁的最长时间，默认 15000（0–120000）；超时返回 `STORE_BUSY`。
- `lockStaleMs`：锁心跳超过该时长未更新才视为崩溃残留，默认 30000（1000–600000）；持锁期间会按 1/3 该时长更新心跳。
- `affectPolicies`：`default` / `preset:<name>` / `session:<id>` 的 `{ read, write, enabled }` 策略，合并顺序与 `agentPolicies` 相同；示例：`{ default: { read: true, write: true }, "preset:restricted": { read: false, write: false }, "session:<id>": { write: false } }`。只作用于 affect 智能体工具。
- `agentPolicies`：`default` / `preset:<name>` / `session:<id>` 的 `{ sources, maxResults, enabled }` 读取策略，合并顺序为 default → preset → session。示例：`{ default: { sources: ["memory","session","workspace","timeline","custom"], maxResults: 20 }, "preset:restricted": { sources: ["memory"], maxResults: 8 }, "session:<id>": { enabled: false } }`。
- `dshPetDataDir`：可选覆盖 dsh-pet 用户数据目录；默认使用 `DSH_PET_DATA_DIR`，否则 `$DSH_HOME/dsh-pet`。人格卡只读该目录下的 `main-config.jsonc` / `main-config.json` 与 `pet/*-config.jsonc`。
- `recallBudget`：dsh-pet 证据块预算；默认 `{ memoryLimit: 5, episodeLimit: 2, maxChars: 2600, maxMemoryChars: 320, maxEpisodeChars: 220, affectLimit: 0, maxAffectChars: 280 }`。值为 0 的 `episodeLimit` 可关闭片段注入；`affectLimit` 默认 0 关闭宠物只读 affect，设为 1–10 才开启；`maxAffectChars` 是独立于 `maxChars` 的情感块字符预算（80–1200）。
- 环境变量 `DSH_MEMORY_BOOK_FILE` 也可覆盖 store 路径。

## 验证

```powershell
node --test
```

测试使用 Node 内置的 test runner，无需安装依赖（package.json 也提供 `npm test`、`npm run check`、`npm run bench`）。67 个测试覆盖：Memory Core 的持久化/去重/搜索/召回/候选/片段、会话与宠物排除（包括 `*` 总开关）、可逆回收站/恢复合并/过期、批量审阅、导出导入/快照、可解释召回、provider 的 capture/recall 与召回预算、Host 工具/路由、工作区与 Timeline 只读适配器、统一来源路由/工具、敏感脱敏、冲突检测/整合候选/确认后移入回收站、生命周期、混合召回回退、Memory Hub provider 注册/来源过滤/策略/外部错误隔离、读取工具策略与懒加载健康、客户端中英文字典键与占位符、证据脱敏与溯源解析、整合溯源、来源级反馈持久化/导入导出与 Hub 排序、工作台过期与陈旧计数、搜索存候选与确认前冲突提示、affect 与记忆隔离/脱敏/过期/清理/级联与导入导出、整合退休 affect 回归、memoryAffect owner/session 隔离与工具、active 配额与过期清理、dsh-pet 只读 affect（默认关闭/独立预算/仅已召回记忆/暂停拦截）、dsh-pet 人格只读解析（含默认人格回落）、手动写入 action、affect 来源/修订与完整变更历史、persona 目标注入、只读注入预览与注入状态、独立文件存储与旧 store 迁移、写入限流、affectPolicies 工具策略、历史上限与清空、双 core 并发写入与读刷新、锁超时/过期锁恢复、迁移与清空前的快照、损坏 affect 文件恢复、搜索文本缓存失效、agentOnboarding 预设/策略、memory_agent_context、preset 切换后的 owner/策略、模板工具 allowlist 对齐、pre-migration 快照捕获旧状态、companion 接管回合保留 episode 但不重复语义抽取。

发布前的实际验证（本机 DSH 桌面版）：

- 插件状态 active，HMR 后界面与 API 生效；
- 回忆册新增/编辑/置顶/忘记、候选确认、原文搜索、片段忘记；
- 排除当前会话：条目隐藏并出现隐藏计数；`memory_recall` 不返回该条；该会话的 `memory_remember` 被拒绝；原文检索结果不再包含当前会话；重新纳入后恢复；
- 常驻宠物总开关在空 store 时也显示；点「暂停所有宠物记忆」后 `pets: ["*"]` 持久化、宠物作用域写入被拒绝；已有宠物记忆隐藏并显示隐藏计数，点「恢复所有宠物记忆」后恢复；单独的宠物暂停也验证过；所有临时测试记忆与排除记录已清理；
- 0.4 UI：忘记测试记忆后进入回收站（显示保留 30 天）→ 恢复 → 再次忘记 → 清空回收站；批量确认 2 条导入候选；通过界面导出 JSON、导入含 2 条候选的 JSON 并生成快照；操作后 store 的 entries/episodes/trash 均为 0。
- 0.4 测试：18 个测试全部通过（含 Host 工具/路由、provider 预算、可解释召回）。
- 0.5 UI：在「全源检索」输入「统一来源」，返回 17 条（会话原文 1、工作区文件 8、时间线 8；当前工作区扫描 153 个文本文件，没有来源错误）。工作区与 Timeline 结果只读展示，未复制或写入来源。
- 0.5 测试：21 个测试全部通过（新增工作区/Timeline 适配器、统一来源路由/工具、来源过滤与独立错误）。
- 0.6 UI：两条相反测试记忆 → 「检查潜在冲突」发现 `opposite` → 生成整合候选（待确认 1，原 2 条保留）→ 确认后生效 1、原 2 条进入回收站；随后清空回收站并确认 store 为 0。
- 0.6 测试：26 个测试全部通过（新增脱敏、冲突/整合确认、生命周期、混合召回与 Host 路由/工具）。
- 1.0 UI：HMR 后「健康概览」可见并展开：显示 store 路径/大小、各类计数、1 份快照、5 个内置来源、0 个外部来源和反馈合计；记忆面板仍显示全源检索与冲突/整合。
- 1.0 测试：30 个测试全部通过（新增 Memory Hub 策略/路由、外部 provider 隔离、Host 反馈/健康、反馈排序与核心回归）。
- 1.1 UI：HMR 后回忆册只剩「长期记忆」「搜索」两个标签；「搜索」执行 `Memory Book` 返回 17 条跨源结果，只读无错误；「健康概览」展开时按需请求并出现「刷新健康」按钮，显示 186 B store、5 个内置来源、0 反馈。
- 1.1 测试：31 个测试全部通过（新增读取工具策略覆盖与懒加载健康断言）。
- 2.0 UI：HMR 后「待处理工作台（0）」可见；「搜索」`Memory Book` 仍返回 17 条结果，每条有「存为候选」且结果下有「来源反馈」；点第一条工作区结果存为候选后提示已保存，工作台变为 1，候选卡展开「证据 / 溯源（1）」显示 `workspace · dsh-memory-book/client.js · dsh-memory-book/client.js:144`；忽略→回收站 1→清空回收站，store 的 entries/episodes/trash=0、sourceFeedback={}。
- 2.0 测试：35 个测试全部通过（新增证据/溯源、来源反馈与 Hub 排序、工作台、搜索存候选、单条/批量确认冲突提示、陈旧与过期清理）。
- 2.1 UI：F5 后顶部有三个并列标签「长期记忆」「搜索」「情感分区」；切到「情感分区」，1 条记录显示 `persona:maid`、角色优先级 5、会话 `affect-ui-test`、标签 `important-to-me`/`warm`、备注和目标记忆预览；移除标记后分区为空，切回长期记忆仍为生效 1 且不显示 affect 记录；之后忘记并清空回收站，store 的 entries/episodes/trash/affect=0、sourceFeedback={}。
- 2.1 测试：38 个测试全部通过（新增 affect 脱敏/隔离/upsert/过期、过滤清理、导入导出、Host action、健康分离与级联删除）。
- 2.1.1 测试：39 个测试全部通过（新增整合确认退休原记忆时清理 affect、保留候选自身标记的回归）。
- 3.0 测试：42 个测试全部通过（新增独立 memoryAffect 服务、owner/session 作用域、三个 affect 工具、跨 owner/会话拒绝、active 配额、过期清理）。
- 3.1 测试：45 个测试全部通过（新增 dsh-pet 只读 affect 默认关闭、`pet:<id>` 隔离、仅已召回记忆、事实块不变、暂停拒绝写入/不注入、`ownerForPet`）。
- 3.2 测试：50 个测试全部通过（新增 JSONC 解析、dsh-pet 实例/条目人格回落、pet pack、`petProfiles`、`markPetAffect`、无效/暂停宠物拒绝）。
- 3.2 UI：实机 F5 打开情感分区，显示只读 dsh-pet 人格卡（1 只，实例级）；打开手动表单保存后出现 `pet:main` 的 4 级 `warm` 标记和成功提示；用 provider 核对默认 `affectLimit=0` 不注入、`affectLimit=2` 时注入独立情感块。随后清理测试记忆/affect/trash，确认 stats=0、affect=0。
- 3.3 测试：52 个测试全部通过（新增来源 createdBy/updatedBy/revision、无 source 更新保留旧来源、provenance 经磁盘重载保留、persona 目标注入与 owner 过滤、petProfiles 注入状态）。
- 3.3 UI：实机 F5 打开情感分区，确认 owner 筛选和宠物注入状态可见；保存 persona 目标手动标记后显示「来源：手动 · 修订 1」「目标：角色 pet:main」以及人格卡的「对自身人格设定的情感标记：1 条」；provider 开启 `affectLimit` 时无需召回事实记忆即可注入 persona 情感块，默认关闭仍不注入；随后清理测试数据为零。
- 3.4 测试：54 个测试全部通过（新增 affectHistory 的 created/updated/forgotten/cleared/cascade/reload 覆盖、Host affectHistory、只读 petAffectPreview、暂停预览、dsh-pet 默认人格发现与回落、显式空人设覆盖默认）。
- 3.4 UI：实机 F5 打开情感分区，显示「最近变更（2）」「预览宠物将看到的内容」入口；pet 标记显示「来源：手动 · 修订 2」与「编辑标记」，点击后手动表单回填了标签和备注。测试数据随后清理：stats=0、affect=0、affectHistory=0、trash=0。
- 3.5 测试：57 个测试全部通过（新增独立 affect 文件/legacy 迁移、滚动写入限流、历史容量与清空、Host clearAffectHistory、affectPolicies preset/session 合并）。
- 3.5 实机：F5 重载后旧 store 正常显示 pet 标记与「最近变更（2）」；实机写入后主 `memories.json` 不再含 `affect`/`affectHistory`，数据写入 `memories-affect.json`，重载记录和修订仍可见；清理后两文件均为空。
- 3.6 测试：62 个测试全部通过（新增双 core 并发写入不丢失、跨实例读刷新、锁超时与过期锁恢复、迁移/清空历史/清空 affect 前快照、损坏 affect 文件备份与重建、搜索文本缓存更新后失效）。
- 3.6 性能：同一台机器 4000 条合成记忆，优化前 list 3.631 ms / recall 7.876 ms 每次，优化后多次运行 list 约 1.0–1.2 ms / recall 约 2.6–2.8 ms 每次（约 3×；这是本地合成基准，随机器与数据而变）。跨进程锁与读时签名检查包含在优化后结果中。复现：`npm run bench`。
- 3.7 测试：66 个测试全部通过（新增 agentOnboarding、memory_agent_context、live preset 切换投影、模板 allowlist 对齐、pre-migration 快照内容回归）。
- 3.7 稳定性：3.6 的 62 项测试连续跑 3 次通过；6 个 core 实例并发压力测试（150 条记忆 + 60 条 affect 写入、并发读取）无丢写、无 `.lock`/`.tmp` 残留；实机重载与回忆册界面/预览面板冒烟正常。
- 3.7 实机：安装 `templates/memory-agent-preset` 后新建会话并选择「有记忆的助手」；发现创建后切换 preset 时 header 仍是旧 `ptc`，修复后 `memory_agent_context` 返回 `agentPreset: memory-agent`、`affectOwner: persona:memory-agent`，且 `memory_recall` 可正常调用。临时测试会话已删除；模板 preset 保留在 roster 中。

- 此前还验证过真实 dsh-pet 对话的 provider 注册、capture、后续回合 recall；验证数据已删除。

未承诺：内置嵌入模型/向量数据库（只提供可选接口）、自动裁决冲突（只给候选供审阅）、端到端加密、云同步、多用户。store 是本地明文 JSON，详见 [PRIVACY.md](./PRIVACY.md)。

## 文件

- `index.js` — Host：工具、`/dsh-memory-book/search` 与 `/memory` 路由（统一搜索、待处理工作台、provenance、搜索存候选、来源反馈、affect 分区等 action）、`ctx.provide("memoryBook")`、可选 dsh-pet provider。
- `memory-core.js` — 无 UI 的 Memory Core（JSON 持久化、作用域、去重、搜索/召回、证据与溯源、来源级反馈、独立 affect 分区、排除、候选抽取、episodes）。
- `memory-sources.js` — 只读工作区文本搜索与 Timeline 任务树重放/搜索适配器。
- `memory-provider.js` — dsh-pet 的 recall/capture 与证据格式化。
- `memory-hybrid.js` — 可选的余弦相似度、词法归一化与加权混合分数。
- `memory-hub.js` — Memory Hub provider 注册、per-agent 读取策略、统一路由与来源反馈排序。
- `memory-affect.js` — 面向智能体的独立 `ctx.memoryAffect` 服务（owner-scoped getContext/forgetOwn/clearOwn/pruneExpired/summary）。
- `dsh-pet-profile.js` — 只读 dsh-pet 人格/名字读取器（JSONC、实例/条目/内置默认回落、pet packs）。
- `docs/PROVIDER_SDK.md` — provider SDK、策略配置、内置来源契约与反馈/混合召回接入说明。
- `docs/AGENT_ONBOARDING.md` — 智能体创建与接入清单、persona 记忆约定、`agentOnboarding` / `memory_agent_context`、策略与排查。
- `templates/memory-agent-preset/` — 可复制的 DSH 智能体 preset 模板（有记忆的助手，显式 Memory Book 工具 allowlist）。
- `client.js` — composer dock 按钮、长期记忆/搜索/情感分区（三个顶级标签）、待处理工作台、证据折叠、搜索存候选、来源反馈、懒加载健康概览、记忆范围、表单与翻译。
- `scripts/benchmark.mjs` — 可复现的 4000 条合成搜索/召回基准（`npm run bench`）。
- `.github/workflows/ci.yml` — Windows/Linux × Node 22/24 测试、语法检查、打包检查，以及 tag 触发的 GitHub Release（附 git bundle）。
- `test/` — 可公开运行的测试。
- `locale/`、`icon.svg`、`package.json`、`cordis.patch.yml`、`CHANGELOG.md`、`PRIVACY.md`、`LICENSE`。

## 许可证

[MIT](./LICENSE)。欢迎提交 issue / PR；请先阅读 [PRIVACY.md](./PRIVACY.md)，不要附带真实记忆、会话、令牌或个人信息。