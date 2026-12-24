window.__ModuleLoader__.load({
  id: "@local/dsh-memory-book",
  factory(require) {
    const React = require("react");
    const ReactDOM = require("react-dom");
    const h = React.createElement;
    const { useState, useEffect, useRef, useId } = React;
    const NS = "memoryBook";

    const DICT = {
      zh: {
        "dock.label": "回忆",
        "dock.tooltip": "回忆册：长期记忆、统一搜索与情感分区",
        "panel.title": "回忆册",
        "panel.subtitle": "长期记忆、统一搜索与独立情感分区",
        "tabs.label": "回忆册视图",
        "tabs.memory": "长期记忆",
        "tabs.raw": "原文检索",
        "tabs.unified": "搜索",
        "tabs.affect": "情感分区",
        "unified.placeholder": "搜索记忆、原文、工作区文件、时间线与宠物片段…",
        "unified.label": "全源只读搜索",
        "unified.hint": "只读联合检索：长期记忆、会话原文、当前工作区文本文件、当前会话时间线任务、宠物片段。不会修改任何来源。",
        "unified.emptyQuery": "先输入一个词或短语。",
        "unified.searching": "正在联合检索…",
        "unified.failed": "全源检索失败，请稍后再试。",
        "unified.found": "找到 {count} 条跨源结果",
        "unified.empty": "各来源都没有匹配项。",
        "unified.counts": "记忆 {memory} · 会话 {session} · 工作区 {workspace} · 时间线 {timeline} · 宠物 {episode}",
        "unified.source.memory": "长期记忆",
        "unified.source.session": "会话原文",
        "unified.source.workspace": "工作区文件",
        "unified.source.timeline": "时间线",
        "unified.source.episode": "宠物片段",
        "unified.openSession": "打开来源会话",
        "unified.sourceErrors": "部分来源不可用：{errors}",
        "unified.line": "第 {line} 行",
        "unified.pet": "宠物：{pet}",
        "unified.workspaceInfo": "工作区：{root} · 扫描 {scanned} 个文本文件",
        "unified.workspaceTruncated": "只扫描了前 {count} 个文本文件，结果可能不完整。",
        "unified.workspaceUnavailable": "当前会话没有可读的工作区目录。",
        "unified.timelineUnavailable": "当前会话没有可读的时间线数据。",
        "action.close": "关闭回忆册",
        "search.label": "搜索所有会话",
        "search.placeholder": "搜索以前聊过的词或句子…",
        "search.button": "搜索",
        "search.searching": "搜索中…",
        "search.hint": "按原文字面匹配，不是语义搜索。输入一个会出现在对话里的词或短语。",
        "search.emptyQuery": "先输入一个词或短语。",
        "search.failed": "搜索失败，请稍后再试。",
        "search.unavailable": "当前页面连接不到会话搜索服务，请刷新后再试。",
        "search.empty": "没有找到相关回忆。",
        "search.found": "找到 {count} 个会话",
        "search.more": "还有更多匹配，试试更具体的关键词。",
        "recent.title": "最近的会话",
        "recent.empty": "还没有可搜索的会话。",
        "result.fallbackTitle": "未命名会话",
        "result.open": "打开会话：{title}",
        "result.noSnippet": "（没有可显示的片段）",
        "open.unavailable": "无法打开该会话。",
        "memory.searchPlaceholder": "搜索长期记忆和候选…",
        "memory.searchLabel": "搜索长期记忆",
        "memory.hint": "这里只搜索长期记忆；想找原话或跨来源请切换到“搜索”。在 dsh-pet 里说“记住：…”会保存为置顶记忆，说“我喜欢…”之类会进入待确认。",
        "memory.loading": "正在加载长期记忆…",
        "memory.loadFailed": "读取长期记忆失败，请稍后再试。",
        "memory.empty": "还没有长期记忆。可以点“记一条”，或在对话里明确说“记住…”。",
        "memory.searchEmpty": "没有匹配这条查询的长期记忆。",
        "memory.stats": "生效 {active} · 待确认 {candidate} · 置顶 {pinned}",
        "memory.add": "记一条",
        "memory.edit": "编辑",
        "memory.save": "保存",
        "memory.cancel": "取消",
        "memory.pin": "置顶",
        "memory.unpin": "取消置顶",
        "memory.forget": "忘记",
        "memory.confirmForget": "确认忘记",
        "memory.confirm": "确认",
        "memory.ignore": "忽略",
        "memory.pinnedTag": "置顶",
        "memory.saved": "已保存。",
        "memory.redactedSaved": "已保存；检测到敏感令牌并已自动脱敏。",
        "memory.created": "已记住。",
        "memory.confirmed": "已确认。",
        "memory.forgotten": "已忘记。",
        "memory.actionError": "操作失败，请稍后再试。",
        "memory.form.titleNew": "新增长期记忆",
        "memory.form.titleEdit": "编辑长期记忆",
        "memory.form.textLabel": "记忆内容",
        "memory.form.textPlaceholder": "例如：用户喜欢喝薄荷茶。",
        "memory.form.textRequired": "请先填写记忆内容。",
        "memory.form.kindLabel": "类型",
        "memory.form.scopeLabel": "作用域",
        "memory.form.scopePlaceholder": "user / pet:main / workspace:name",
        "memory.form.scopeInvalid": "作用域格式应像 user、pet:main 或 workspace:name。",
        "memory.form.pinnedLabel": "置顶（每次召回优先带上）",
        "memory.kind.fact": "事实",
        "memory.kind.preference": "偏好",
        "memory.kind.relation": "关系",
        "memory.kind.event": "事件",
        "memory.kind.promise": "约定",
        "memory.kind.note": "备注",
        "memory.scope.user": "用户",
        "memory.sources.session": "来自会话 {id}",
        "memory.sources.pet": "来自宠物 {pet} 的对话",
        "memory.sources.manual": "手动记录",
        "memory.sourceOpen": "查看来源",
        "memory.section.active": "已生效 · {count}",
        "memory.section.candidates": "待确认 · {count}",
        "memory.section.episodes": "最近宠物对话片段 · {count}",
        "memory.integration.on": "dsh-pet：已接入 memory-book provider",
        "memory.integration.off": "dsh-pet：尚未接入",
        "memory.integration.error": "dsh-pet 接入错误：{error}",
        "memory.episode.user": "用户：{text}",
        "memory.episode.pet": "宠物：{text}",
        "memory.forgetEpisode": "忘记片段",
        "memory.confirmForgetEpisode": "确认忘记片段",
        "memory.episodeForgotten": "已忘记宠物对话片段。",
        "memory.trashCount": "回收站 {count}",
        "memory.trash.summary": "回收站 · {count}",
        "memory.trash.empty": "回收站是空的。",
        "memory.trash.entry": "记忆",
        "memory.trash.episode": "对话片段",
        "memory.trash.deletedAt": "删除于 {when}",
        "memory.trash.expired": "已过期",
        "memory.trash.restore": "恢复",
        "memory.trash.restored": "已恢复。",
        "memory.trash.restoredMerged": "已恢复并合并到现有记忆。",
        "memory.trash.alreadyPresent": "这条内容已经存在。",
        "memory.trash.clear": "清空回收站",
        "memory.trash.clearAgain": "确认清空？",
        "memory.trash.cleared": "已清空回收站。",
        "memory.trash.retention": "删除后默认保留 {days} 天，可随时恢复。",
        "memory.candidate.confirmAll": "全部确认",
        "memory.candidate.confirmAllAgain": "再次点击确认全部",
        "memory.candidate.ignoreAll": "全部忽略",
        "memory.candidate.ignoreAllAgain": "再次点击忽略全部",
        "memory.candidate.bulkConfirmed": "已确认 {count} 条候选。",
        "memory.candidate.bulkIgnored": "已忽略 {count} 条候选（已移入回收站）。",
        "memory.backup.title": "备份与恢复",
        "memory.backup.note": "导出会下载当前长期记忆、宠物片段和排除规则（不含回收站）。导入采用合并模式，并会先保存快照。",
        "memory.backup.export": "导出备份",
        "memory.backup.import": "导入合并",
        "memory.backup.exported": "已导出备份。",
        "memory.backup.imported": "已导入：{entries} 条记忆、{episodes} 条片段。",
        "memory.backup.importError": "导入失败：请选择 Memory Book 导出的 JSON 文件。",
        "memory.archivedCount": "归档 {count}",
        "memory.conflicts.title": "冲突与整合",
        "memory.conflicts.check": "检查潜在冲突",
        "memory.conflicts.checking": "正在检查…",
        "memory.conflicts.hint": "启发式检查同一作用域、同一类型的生效记忆；只生成待确认的整合候选，不会自动覆盖原记忆。",
        "memory.conflicts.empty": "没有发现明显的冲突或重叠。",
        "memory.conflicts.failed": "检查冲突失败，请稍后再试。",
        "memory.conflicts.create": "生成整合候选",
        "memory.conflicts.creating": "正在生成…",
        "memory.conflicts.created": "已生成整合候选；确认前不会改动原记忆。",
        "memory.conflicts.createFailed": "生成整合候选失败。",
        "memory.conflicts.similarity": "相似度 {value}",
        "memory.conflicts.between": "涉及：{entries}",
        "memory.conflicts.type.opposite": "相反表述",
        "memory.conflicts.type.different_value": "数值不同",
        "memory.conflicts.type.near_duplicate": "近似重复",
        "memory.conflicts.type.overlap": "主题重叠",
        "memory.conflicts.confirmNote": "确认该候选后，原记忆会移入回收站（可恢复）。",
        "memory.health.title": "健康概览",
        "memory.health.store": "存储：{path} · {size}",
        "memory.health.counts": "生效 {active} · 候选 {candidate} · 归档 {archived} · 片段 {episodes} · 回收站 {trash}（过期 {expired}）",
        "memory.health.snapshots": "快照：{count} 份",
        "memory.health.providers": "召回来源：{builtin} 个内置 + {external} 个外部（{names}）",
        "memory.health.feedback": "召回反馈：有帮助 {helpful} · 没帮助 {notHelpful}",
        "memory.health.refresh": "刷新健康",
        "memory.health.loading": "正在刷新健康…",
        "memory.health.sourceFeedback": "来源级反馈：有帮助 {helpful} · 没帮助 {notHelpful}",
        "memory.health.affect": "情感分区：{count} 条（独立，不计入长期记忆）",
        "affect.title": "情感分区（{count}）",
        "affect.hint": "与长期记忆隔离：这里的优先级、标签和备注不会改变记忆内容、召回、冲突或统计，只表达该角色/会话的情感标记。",
        "affect.empty": "情感分区为空。",
        "affect.loading": "正在加载情感分区…",
        "affect.loadFailed": "情感分区操作失败，请重试。",
        "affect.salience": "角色优先级 {value}",
        "affect.target.memory": "标记记忆：{text}",
        "affect.target": "目标：{type} {id}",
        "affect.targetType.memory": "记忆",
        "affect.targetType.persona": "角色",
        "affect.targetType.session": "会话",
        "affect.expires": "有效期至 {when}",
        "affect.remove": "移除标记",
        "affect.clear": "清空情感分区",
        "affect.confirmClear": "确认清空情感分区？",
        "affect.removed": "已移除情感标记。",
        "affect.cleared": "已清空 {count} 条情感标记。",
        "affect.pruneExpired": "清理 {count} 条过期标记",
        "affect.pruned": "已清理 {count} 条过期情感标记。",
        "affect.emptyFiltered": "该 owner 下没有情感标记。",
        "affect.filter.owner": "按 owner 筛选",
        "affect.filter.all": "全部 owner",
        "affect.source.agent": "智能体",
        "affect.source.host": "Host API",
        "affect.source.manual": "手动",
        "affect.source.unknown": "未知",
        "affect.sourceBadge": "来源：{source} · 修订 {revision}",
        "affect.source.cascade": "级联清理",
        "affect.source.import": "导入",
        "affect.edit": "编辑标记",
        "affect.preview.title": "预览宠物将看到的内容",
        "affect.preview.hint": "只读预览：使用当前选中的宠物与查询，不写入记忆或 affect。",
        "affect.preview.placeholder": "输入一个查询，例如：薄荷茶",
        "affect.preview.queryLabel": "预览查询",
        "affect.preview.button": "生成预览",
        "affect.preview.loading": "正在生成预览…",
        "affect.preview.failed": "生成预览失败。",
        "affect.preview.enabled": "宠物 affect 注入已开启；预览包含事实块与独立情感块。",
        "affect.preview.disabled": "宠物 affect 注入未开启；预览只包含事实内容。",
        "affect.preview.paused": "宠物已暂停；不会注入 affect。",
        "affect.preview.empty": "没有可预览的内容。",
        "affect.history.title": "最近变更（{count}）",
        "affect.history.hint": "只记录操作类型、来源与目标，不记录备注正文；最多保留 500 条。",
        "affect.history.created": "新增标记",
        "affect.history.updated": "更新标记",
        "affect.history.forgotten": "移除标记",
        "affect.history.cleared": "清空标记",
        "affect.history.cascade": "级联清理",
        "affect.history.imported": "导入",
        "affect.history.removed": "移除 {count} 条",
        "affect.history.count": "涉及 {count} 条",
        "affect.history.source": "来源：{source}",
        "affect.history.clear": "清空变更历史",
        "affect.history.confirmClear": "确认清空全部变更历史？",
        "affect.history.cleared": "已清空 {count} 条变更历史。",
        "affect.history.mode.replace": "替换",
        "affect.history.mode.merge": "合并",
        "affect.petProfiles.title": "dsh-pet 人格设定（只读，{count}）",
        "affect.petProfiles.personaMarks": "对自身人格设定的情感标记：{count} 条",
        "affect.petStatus.enabled": "宠物 affect 注入：已开启（最多 {limit} 条 / {chars} 字）",
        "affect.petStatus.disabled": "宠物 affect 注入：未开启（recallBudget.affectLimit=0）",
        "affect.petProfiles.hint": "从 dsh-pet 用户配置按需读取；不复制人格正文到回忆册。实例级人设优先于所属条目。",
        "affect.petProfiles.source.instance": "实例级人设",
        "affect.petProfiles.source.entry": "条目级人设",
        "affect.petProfiles.source.default": "默认人格",
        "affect.petProfiles.source.none": "未设置人设",
        "affect.petProfiles.noPersona": "这只宠物还没有设置人格正文。",
        "affect.pet.open": "为宠物添加情感标记（手动）",
        "affect.pet.close": "收起手动添加",
        "affect.pet.formTitle": "手动为宠物添加情感标记",
        "affect.pet.formHint": "当前 dsh-pet 0.4.14 没有 affect 写入钩子，这是可用的手动桥接；标记写入该宠物自己的 pet:<id> owner，只影响其只读 affect 上下文。",
        "affect.pet.petLabel": "宠物",
        "affect.pet.targetTypeLabel": "目标类型",
        "affect.pet.personaTargetHint": "将标记该宠物自己的角色/人格设定，不需要选择记忆。",
        "affect.pet.memoryLabel": "目标记忆",
        "affect.pet.salienceLabel": "宠物重视度",
        "affect.pet.tagsLabel": "情感标签（逗号分隔）",
        "affect.pet.tagsPlaceholder": "warm, important-to-me",
        "affect.pet.noteLabel": "宠物备注",
        "affect.pet.notePlaceholder": "例如：和主人一起喝茶很开心",
        "affect.pet.save": "保存宠物情感标记",
        "affect.pet.saved": "已为宠物保存情感标记。",
        "affect.pet.saveFailed": "保存宠物情感标记失败。",
        "affect.pet.missing": "请选择宠物和目标记忆。",
        "affect.pet.noMemories": "还没有可标记的记忆，请先在长期记忆中保存一条。",
        "memory.workbench.title": "待处理工作台（{count}）",
        "memory.workbench.hint": "集中查看等待确认、潜在冲突、过期回收站和陈旧记忆；清理或归档前会保留可恢复路径。",
        "memory.workbench.empty": "当前没有需要处理的记忆。",
        "memory.workbench.candidates": "待确认候选：{count}",
        "memory.workbench.conflicts": "潜在冲突：{count}",
        "memory.workbench.expiredTrash": "过期回收站：{count}",
        "memory.workbench.stale": "陈旧未归档（≥{days} 天）：{count}",
        "memory.workbench.refresh": "刷新待处理",
        "memory.workbench.refreshing": "正在刷新待处理…",
        "memory.workbench.showConflicts": "查看冲突",
        "memory.workbench.purgeExpired": "清理过期回收站",
        "memory.workbench.archiveStale": "归档陈旧记忆",
        "memory.workbench.purged": "已清理 {count} 条过期回收站记录。",
        "memory.workbench.archived": "已归档 {count} 条陈旧记忆。",
        "memory.conflicts.afterConfirm": "已确认，但发现 {count} 个潜在冲突，请查看下方建议。",
        "unified.capture": "存为候选",
        "unified.capture.saving": "正在保存候选…",
        "unified.capture.created": "已保存为待确认候选；请在「长期记忆」里确认。",
        "unified.capture.existing": "已合并到现有候选或记忆，并补充了证据。",
        "unified.capture.failed": "存为候选失败，请重试。",
        "unified.sourceFeedback.title": "来源反馈",
        "unified.sourceFeedback.hint": "告诉回忆册这次哪个来源真正有用；有帮助的来源会在后续统一搜索的轮询顺序中略微靠前。",
        "unified.sourceFeedback.helpful": "有帮助",
        "unified.sourceFeedback.notHelpful": "没帮助",
        "unified.sourceFeedback.saved": "已记录 {source} 来源反馈。",
        "memory.evidence.title": "证据 / 溯源（{count}）",
        "memory.evidence.consolidated": "由 {count} 条记忆整合",
        "memory.evidence.consolidates": "原记忆：{ids}",
        "memory.feedback.helpful": "有帮助",
        "memory.feedback.notHelpful": "没帮助",
        "memory.feedback.saved": "已记录召回反馈。",
        "memory.scope.title": "记忆范围",
        "memory.scope.current": "当前会话：{title}",
        "memory.scope.currentUnknown": "当前会话",
        "memory.scope.included": "已纳入",
        "memory.scope.excluded": "已排除",
        "memory.excludeSession": "不记住此会话",
        "memory.includeSession": "重新纳入",
        "memory.scope.hint": "排除后，此会话不会出现在统一搜索的会话来源，来源为它的长期记忆也会隐藏；数据不会删除，可随时重新纳入。",
        "memory.excludedSessions": "已排除的会话 · {count}",
        "memory.hiddenCount": "另有 {count} 条被排除",
        "memory.emptyHidden": "当前没有可见的长期记忆；有 {count} 条被排除规则隐藏。",
        "memory.sessionExcludedNotice": "已排除此会话。",
        "memory.sessionIncludedNotice": "已重新纳入此会话。",
        "memory.scope.petsTitle": "宠物对话记忆",
        "memory.scope.pet": "宠物：{pet}",
        "memory.pausePet": "暂停记忆",
        "memory.resumePet": "恢复记忆",
        "memory.petExcludedNotice": "已暂停记录该宠物的对话。",
        "memory.petIncludedNotice": "已恢复记录该宠物的对话。",
        "memory.scope.petHint": "暂停后不会捕获新对话，已有片段和宠物作用域记忆会隐藏，可随时恢复。",
        "memory.scope.petGlobal": "dsh-pet 对话记忆",
        "memory.scope.petsAllExcluded": "全部已暂停",
        "memory.scope.petsSomeExcluded": "部分已暂停",
        "memory.pauseAllPets": "暂停所有宠物记忆",
        "memory.resumeAllPets": "恢复所有宠物记忆",
        "memory.allPetsExcludedNotice": "已暂停全部宠物对话记忆。",
        "memory.allPetsIncludedNotice": "已恢复全部宠物对话记忆。",
      },
      en: {
        "dock.label": "Recall",
        "dock.tooltip": "Memory Book: long-term memory, unified search, and affect partition",
        "panel.title": "Memory Book",
        "panel.subtitle": "Long-term memory, unified search, and a separate affect partition",
        "tabs.label": "Memory Book views",
        "tabs.memory": "Long-term memory",
        "tabs.raw": "Raw recall",
        "tabs.unified": "Search",
        "tabs.affect": "Affect",
        "unified.placeholder": "Search memories, session text, workspace files, Timeline, and pet excerpts…",
        "unified.label": "Unified read-only search",
        "unified.hint": "Read-only combined search: long-term memories, raw session text, current workspace files, current-session Timeline tasks, and pet excerpts. Nothing is changed.",
        "unified.emptyQuery": "Enter a word or phrase first.",
        "unified.searching": "Searching all sources…",
        "unified.failed": "Unified search failed. Try again.",
        "unified.found": "{count} results across sources",
        "unified.empty": "No source matched.",
        "unified.counts": "Memory {memory} · sessions {session} · workspace {workspace} · Timeline {timeline} · pet {episode}",
        "unified.source.memory": "Long-term memory",
        "unified.source.session": "Session text",
        "unified.source.workspace": "Workspace file",
        "unified.source.timeline": "Timeline",
        "unified.source.episode": "Pet excerpt",
        "unified.openSession": "Open source session",
        "unified.sourceErrors": "Some sources are unavailable: {errors}",
        "unified.line": "line {line}",
        "unified.pet": "pet: {pet}",
        "unified.workspaceInfo": "Workspace: {root} · scanned {scanned} text files",
        "unified.workspaceTruncated": "Only the first {count} text files were scanned; results may be incomplete.",
        "unified.workspaceUnavailable": "This session has no readable workspace directory.",
        "unified.timelineUnavailable": "This session has no readable Timeline data.",
        "action.close": "Close Memory Book",
        "search.label": "Search all sessions",
        "search.placeholder": "Search for a word or phrase from earlier chats…",
        "search.button": "Search",
        "search.searching": "Searching…",
        "search.hint": "Literal text matching, not semantic search. Enter a word or phrase likely to appear in the conversation.",
        "search.emptyQuery": "Enter a word or phrase first.",
        "search.failed": "Search failed. Try again.",
        "search.unavailable": "This page cannot reach session search. Refresh and try again.",
        "search.empty": "No matching memories found.",
        "search.found": "{count} sessions found",
        "search.more": "More matches exist; try a narrower query.",
        "recent.title": "Recent sessions",
        "recent.empty": "There are no sessions to search yet.",
        "result.fallbackTitle": "Untitled session",
        "result.open": "Open session: {title}",
        "result.noSnippet": "(no snippet available)",
        "open.unavailable": "Could not open that session.",
        "memory.searchPlaceholder": "Search long-term memories and candidates…",
        "memory.searchLabel": "Search long-term memory",
        "memory.hint": "This tab searches saved memories. Switch to Search for exact wording or cross-source results. In dsh-pet, “remember: …” is saved as a pinned memory; statements like “I like …” become candidates awaiting confirmation.",
        "memory.loading": "Loading long-term memory…",
        "memory.loadFailed": "Could not load long-term memory. Try again.",
        "memory.empty": "No long-term memories yet. Use New memory, or explicitly say “remember …” in a conversation.",
        "memory.searchEmpty": "No long-term memory matches this query.",
        "memory.stats": "{active} active · {candidate} pending · {pinned} pinned",
        "memory.add": "New memory",
        "memory.edit": "Edit",
        "memory.save": "Save",
        "memory.cancel": "Cancel",
        "memory.pin": "Pin",
        "memory.unpin": "Unpin",
        "memory.forget": "Forget",
        "memory.confirmForget": "Confirm forget",
        "memory.confirm": "Confirm",
        "memory.ignore": "Ignore",
        "memory.pinnedTag": "Pinned",
        "memory.saved": "Saved.",
        "memory.redactedSaved": "Saved; a sensitive token was detected and redacted automatically.",
        "memory.created": "Remembered.",
        "memory.confirmed": "Confirmed.",
        "memory.forgotten": "Forgotten.",
        "memory.actionError": "That action failed. Try again.",
        "memory.form.titleNew": "New long-term memory",
        "memory.form.titleEdit": "Edit long-term memory",
        "memory.form.textLabel": "Memory",
        "memory.form.textPlaceholder": "For example: The user prefers mint tea.",
        "memory.form.textRequired": "Enter the memory first.",
        "memory.form.kindLabel": "Kind",
        "memory.form.scopeLabel": "Scope",
        "memory.form.scopePlaceholder": "user / pet:main / workspace:name",
        "memory.form.scopeInvalid": "Scope should look like user, pet:main, or workspace:name.",
        "memory.form.pinnedLabel": "Pin (include first in every recall)",
        "memory.kind.fact": "Fact",
        "memory.kind.preference": "Preference",
        "memory.kind.relation": "Relation",
        "memory.kind.event": "Event",
        "memory.kind.promise": "Promise",
        "memory.kind.note": "Note",
        "memory.scope.user": "User",
        "memory.sources.session": "From session {id}",
        "memory.sources.pet": "From a conversation with pet {pet}",
        "memory.sources.manual": "Entered manually",
        "memory.sourceOpen": "View source",
        "memory.section.active": "Active · {count}",
        "memory.section.candidates": "Needs confirmation · {count}",
        "memory.section.episodes": "Recent pet conversation excerpts · {count}",
        "memory.integration.on": "dsh-pet: memory-book provider connected",
        "memory.integration.off": "dsh-pet: not connected",
        "memory.integration.error": "dsh-pet connection error: {error}",
        "memory.episode.user": "User: {text}",
        "memory.episode.pet": "Pet: {text}",
        "memory.forgetEpisode": "Forget excerpt",
        "memory.confirmForgetEpisode": "Confirm forget",
        "memory.episodeForgotten": "Pet excerpt forgotten.",
        "memory.trashCount": "Trash {count}",
        "memory.trash.summary": "Trash · {count}",
        "memory.trash.empty": "Trash is empty.",
        "memory.trash.entry": "Memory",
        "memory.trash.episode": "Conversation excerpt",
        "memory.trash.deletedAt": "Deleted {when}",
        "memory.trash.expired": "Expired",
        "memory.trash.restore": "Restore",
        "memory.trash.restored": "Restored.",
        "memory.trash.restoredMerged": "Restored and merged into an existing memory.",
        "memory.trash.alreadyPresent": "That item is already present.",
        "memory.trash.clear": "Empty trash",
        "memory.trash.clearAgain": "Confirm empty trash?",
        "memory.trash.cleared": "Trash emptied.",
        "memory.trash.retention": "Deleted items are kept for {days} days by default and can be restored.",
        "memory.candidate.confirmAll": "Confirm all",
        "memory.candidate.confirmAllAgain": "Click again to confirm all",
        "memory.candidate.ignoreAll": "Ignore all",
        "memory.candidate.ignoreAllAgain": "Click again to ignore all",
        "memory.candidate.bulkConfirmed": "Confirmed {count} candidates.",
        "memory.candidate.bulkIgnored": "Ignored {count} candidates (moved to trash).",
        "memory.backup.title": "Backup & restore",
        "memory.backup.note": "Export downloads memories, pet excerpts, and exclusions (trash excluded). Import merges data and creates a snapshot first.",
        "memory.backup.export": "Export backup",
        "memory.backup.import": "Import (merge)",
        "memory.backup.exported": "Backup exported.",
        "memory.backup.imported": "Imported {entries} memories and {episodes} excerpts.",
        "memory.backup.importError": "Import failed: choose a JSON file exported by Memory Book.",
        "memory.archivedCount": "archived {count}",
        "memory.conflicts.title": "Conflicts & consolidation",
        "memory.conflicts.check": "Check for conflicts",
        "memory.conflicts.checking": "Checking…",
        "memory.conflicts.hint": "Heuristic check of active memories in the same scope and kind. It only creates a candidate for review; nothing is overwritten automatically.",
        "memory.conflicts.empty": "No obvious conflicts or overlap found.",
        "memory.conflicts.failed": "Conflict check failed. Try again.",
        "memory.conflicts.create": "Create consolidation candidate",
        "memory.conflicts.creating": "Creating…",
        "memory.conflicts.created": "Consolidation candidate created; originals stay unchanged until you confirm it.",
        "memory.conflicts.createFailed": "Could not create the consolidation candidate.",
        "memory.conflicts.similarity": "similarity {value}",
        "memory.conflicts.between": "Between: {entries}",
        "memory.conflicts.type.opposite": "Opposite wording",
        "memory.conflicts.type.different_value": "Different value",
        "memory.conflicts.type.near_duplicate": "Near duplicate",
        "memory.conflicts.type.overlap": "Overlapping topic",
        "memory.conflicts.confirmNote": "Confirming this candidate moves the originals to the trash (restorable).",
        "memory.health.title": "Health overview",
        "memory.health.store": "Store: {path} · {size}",
        "memory.health.counts": "Active {active} · candidates {candidate} · archived {archived} · excerpts {episodes} · trash {trash} (expired {expired})",
        "memory.health.snapshots": "Snapshots: {count}",
        "memory.health.providers": "Recall sources: {builtin} built-in + {external} external ({names})",
        "memory.health.feedback": "Recall feedback: helpful {helpful} · not helpful {notHelpful}",
        "memory.health.refresh": "Refresh health",
        "memory.health.loading": "Refreshing health…",
        "memory.health.sourceFeedback": "Source-level feedback: helpful {helpful} · not helpful {notHelpful}",
        "memory.health.affect": "Affect partition: {count} record(s) (separate, not counted as long-term memory)",
        "affect.title": "Affect partition ({count})",
        "affect.hint": "Isolated from long-term memory: these priorities, tags, and notes do not change memory content, recall, conflicts, or stats. They only express this persona/session's affect markers.",
        "affect.empty": "The affect partition is empty.",
        "affect.loading": "Loading the affect partition…",
        "affect.loadFailed": "The affect partition action failed. Try again.",
        "affect.salience": "Agent priority {value}",
        "affect.target.memory": "Marks memory: {text}",
        "affect.target": "Target: {type} {id}",
        "affect.targetType.memory": "memory",
        "affect.targetType.persona": "persona",
        "affect.targetType.session": "session",
        "affect.expires": "Expires {when}",
        "affect.remove": "Remove marker",
        "affect.clear": "Clear affect partition",
        "affect.confirmClear": "Confirm clearing the affect partition?",
        "affect.removed": "Affect marker removed.",
        "affect.cleared": "Cleared {count} affect marker(s).",
        "affect.pruneExpired": "Prune {count} expired marker(s)",
        "affect.pruned": "Pruned {count} expired affect marker(s).",
        "affect.emptyFiltered": "This owner has no affect markers.",
        "affect.filter.owner": "Filter by owner",
        "affect.filter.all": "All owners",
        "affect.source.agent": "Agent",
        "affect.source.host": "Host API",
        "affect.source.manual": "Manual",
        "affect.source.unknown": "Unknown",
        "affect.sourceBadge": "Source: {source} · revision {revision}",
        "affect.source.cascade": "Cascade",
        "affect.source.import": "Import",
        "affect.edit": "Edit marker",
        "affect.preview.title": "Preview what the pet will see",
        "affect.preview.hint": "Read-only preview using the currently selected pet and query; it does not write memories or affect.",
        "affect.preview.placeholder": "Enter a query, e.g. mint tea",
        "affect.preview.queryLabel": "Preview query",
        "affect.preview.button": "Build preview",
        "affect.preview.loading": "Building preview…",
        "affect.preview.failed": "Failed to build preview.",
        "affect.preview.enabled": "Pet affect injection is on; the preview includes the factual block and a separate feelings block.",
        "affect.preview.disabled": "Pet affect injection is off; the preview includes factual content only.",
        "affect.preview.paused": "The pet is paused; affect is not injected.",
        "affect.preview.empty": "Nothing to preview.",
        "affect.history.title": "Recent changes ({count})",
        "affect.history.hint": "Records only action, source, and target (never note text); keeps the latest 500 events.",
        "affect.history.created": "Created marker",
        "affect.history.updated": "Updated marker",
        "affect.history.forgotten": "Removed marker",
        "affect.history.cleared": "Cleared markers",
        "affect.history.cascade": "Cascade cleanup",
        "affect.history.imported": "Import",
        "affect.history.removed": "removed {count}",
        "affect.history.count": "count {count}",
        "affect.history.source": "source: {source}",
        "affect.history.clear": "Clear change history",
        "affect.history.confirmClear": "Confirm clearing all change history?",
        "affect.history.cleared": "Cleared {count} change history event(s).",
        "affect.history.mode.replace": "replace",
        "affect.history.mode.merge": "merge",
        "affect.petProfiles.title": "dsh-pet persona settings (read-only, {count})",
        "affect.petProfiles.personaMarks": "Affect markers for this pet's own persona: {count}",
        "affect.petStatus.enabled": "Pet affect injection: on (up to {limit} marker(s) / {chars} chars)",
        "affect.petStatus.disabled": "Pet affect injection: off (recallBudget.affectLimit=0)",
        "affect.petProfiles.hint": "Read on demand from dsh-pet user config; persona text is not copied into Memory Book. Instance persona overrides the entry persona.",
        "affect.petProfiles.source.instance": "Instance persona",
        "affect.petProfiles.source.entry": "Entry persona",
        "affect.petProfiles.source.default": "Built-in default persona",
        "affect.petProfiles.source.none": "No persona set",
        "affect.petProfiles.noPersona": "This pet has no persona text set yet.",
        "affect.pet.open": "Add pet affect marker (manual)",
        "affect.pet.close": "Close manual add",
        "affect.pet.formTitle": "Add a pet affect marker manually",
        "affect.pet.formHint": "dsh-pet 0.4.14 has no affect write hook yet; this is the available manual bridge. The marker is written to this pet's own pet:<id> owner and only affects its read-only affect context.",
        "affect.pet.petLabel": "Pet",
        "affect.pet.targetTypeLabel": "Target type",
        "affect.pet.personaTargetHint": "Marks this pet's own role/persona setting; no memory selection needed.",
        "affect.pet.memoryLabel": "Target memory",
        "affect.pet.salienceLabel": "Pet priority",
        "affect.pet.tagsLabel": "Affect tags (comma-separated)",
        "affect.pet.tagsPlaceholder": "warm, important-to-me",
        "affect.pet.noteLabel": "Pet note",
        "affect.pet.notePlaceholder": "e.g. I enjoy drinking tea with my owner",
        "affect.pet.save": "Save pet affect marker",
        "affect.pet.saved": "Pet affect marker saved.",
        "affect.pet.saveFailed": "Failed to save the pet affect marker.",
        "affect.pet.missing": "Choose a pet and a target memory.",
        "affect.pet.noMemories": "No memories to mark yet. Save a long-term memory first.",
        "memory.workbench.title": "Pending workbench ({count})",
        "memory.workbench.hint": "Review candidates, potential conflicts, expired trash, and stale memories together; cleanup and archiving keep recoverable paths.",
        "memory.workbench.empty": "There is nothing pending for this memory store.",
        "memory.workbench.candidates": "Candidates awaiting review: {count}",
        "memory.workbench.conflicts": "Potential conflicts: {count}",
        "memory.workbench.expiredTrash": "Expired trash: {count}",
        "memory.workbench.stale": "Stale and unarchived (≥{days} days): {count}",
        "memory.workbench.refresh": "Refresh pending",
        "memory.workbench.refreshing": "Refreshing pending…",
        "memory.workbench.showConflicts": "Show conflicts",
        "memory.workbench.purgeExpired": "Purge expired trash",
        "memory.workbench.archiveStale": "Archive stale memories",
        "memory.workbench.purged": "Purged {count} expired trash record(s).",
        "memory.workbench.archived": "Archived {count} stale memory(ies).",
        "memory.conflicts.afterConfirm": "Confirmed, but {count} potential conflict(s) were found; review the suggestions below.",
        "unified.capture": "Save as candidate",
        "unified.capture.saving": "Saving candidate…",
        "unified.capture.created": "Saved as a candidate awaiting review; confirm it in Long-term memory.",
        "unified.capture.existing": "Merged into an existing candidate or memory and added the evidence.",
        "unified.capture.failed": "Could not save the candidate. Try again.",
        "unified.sourceFeedback.title": "Source feedback",
        "unified.sourceFeedback.hint": "Tell Memory Book which source was actually useful in this search; helpful sources get a slight ordering preference in future unified round-robin results.",
        "unified.sourceFeedback.helpful": "Helpful",
        "unified.sourceFeedback.notHelpful": "Not helpful",
        "unified.sourceFeedback.saved": "Recorded feedback for the {source} source.",
        "memory.evidence.title": "Evidence / provenance ({count})",
        "memory.evidence.consolidated": "Consolidated from {count} memories",
        "memory.evidence.consolidates": "Originals: {ids}",
        "memory.feedback.helpful": "Helpful",
        "memory.feedback.notHelpful": "Not helpful",
        "memory.feedback.saved": "Recall feedback recorded.",
        "memory.scope.title": "Memory scope",
        "memory.scope.current": "Current conversation: {title}",
        "memory.scope.currentUnknown": "Current conversation",
        "memory.scope.included": "Included",
        "memory.scope.excluded": "Excluded",
        "memory.excludeSession": "Exclude this conversation",
        "memory.includeSession": "Include again",
        "memory.scope.hint": "When excluded, this conversation is hidden from the unified search session source, and memories sourced from it are hidden too. Nothing is deleted; you can include it again at any time.",
        "memory.excludedSessions": "Excluded conversations · {count}",
        "memory.hiddenCount": "{count} hidden by exclusions",
        "memory.emptyHidden": "No visible long-term memories; {count} are hidden by exclusion rules.",
        "memory.sessionExcludedNotice": "Conversation excluded.",
        "memory.sessionIncludedNotice": "Conversation included again.",
        "memory.scope.petsTitle": "Pet conversation memory",
        "memory.scope.pet": "Pet: {pet}",
        "memory.pausePet": "Pause memory",
        "memory.resumePet": "Resume memory",
        "memory.petExcludedNotice": "Pet conversation memory paused.",
        "memory.petIncludedNotice": "Pet conversation memory resumed.",
        "memory.scope.petHint": "While paused, new turns are not captured and existing excerpts and pet-scoped memories are hidden. You can resume at any time.",
        "memory.scope.petGlobal": "dsh-pet conversation memory",
        "memory.scope.petsAllExcluded": "All paused",
        "memory.scope.petsSomeExcluded": "Partly paused",
        "memory.pauseAllPets": "Pause all pet memory",
        "memory.resumeAllPets": "Resume all pet memory",
        "memory.allPetsExcludedNotice": "All pet conversation memory paused.",
        "memory.allPetsIncludedNotice": "All pet conversation memory resumed.",
      },
    };

    const STYLES = [
      ".dsh-memory-trigger { display: inline-flex; align-items: center; gap: 6px; height: 22px; padding: 0 9px; border: 0; border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 22px; cursor: pointer; white-space: nowrap; }",
      ".dsh-memory-trigger:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }",
      ".dsh-memory-trigger-icon { width: 14px; height: 14px; flex: none; display: block; }",
      ".dsh-memory-trigger:focus-visible, .dsh-memory-close:focus-visible, .dsh-memory-search-btn:focus-visible, .dsh-memory-result:focus-visible, .dsh-memory-input:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }",
      ".dsh-memory-dialog button:focus-visible, .dsh-memory-dialog input:focus-visible, .dsh-memory-dialog textarea:focus-visible, .dsh-memory-dialog select:focus-visible { outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }",
      ".dsh-memory-overlay { position: fixed; inset: 0; z-index: 1300; display: flex; align-items: center; justify-content: center; padding: 16px; background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, .24)); }",
      ".dsh-memory-dialog { box-sizing: border-box; width: min(94vw, 680px); max-height: calc(100dvh - 32px); overflow: auto; display: flex; flex-direction: column; gap: 12px; padding: 18px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 12px); background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1, #fff)); color: var(--dsw-alias-label-primary); box-shadow: 0 20px 60px rgba(0, 0, 0, .28); }",
      ".dsh-memory-dialog:focus { outline: none; }",
      ".dsh-memory-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }",
      ".dsh-memory-title { margin: 0; font-size: 16px; line-height: 22px; font-weight: 600; }",
      ".dsh-memory-sub { margin: 2px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }",
      ".dsh-memory-close { flex: none; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 20px; line-height: 1; cursor: pointer; }",
      ".dsh-memory-close:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }",
      ".dsh-memory-tabs { display: flex; gap: 4px; padding-bottom: 4px; border-bottom: 1px solid var(--dsw-alias-border-l2); }",
      ".dsh-memory-tab { appearance: none; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); padding: 6px 10px; font: inherit; font-size: 12px; line-height: 18px; cursor: pointer; }",
      ".dsh-memory-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }",
      ".dsh-memory-tab.is-active { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); font-weight: 600; }",
      ".dsh-memory-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }",
      ".dsh-memory-stats { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; }",
      ".dsh-memory-search { display: flex; gap: 8px; align-items: center; }",
      ".dsh-memory-input { box-sizing: border-box; flex: 1; min-width: 0; height: 36px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; }",
      ".dsh-memory-input::placeholder, .dsh-memory-textarea::placeholder { color: var(--dsw-alias-label-secondary); }",
      ".dsh-memory-search-btn { appearance: none; flex: none; height: 36px; padding: 0 16px; border: 1px solid var(--dsw-alias-label-primary); border-radius: 999px; background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-1); font: inherit; font-size: 12px; line-height: 34px; cursor: pointer; white-space: nowrap; }",
      ".dsh-memory-search-btn:disabled { opacity: .42; cursor: default; }",
      ".dsh-memory-hint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; }",
      ".dsh-memory-status { margin: 0; padding: 8px 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }",
      ".dsh-memory-status.is-error { color: var(--dsw-alias-label-primary); font-weight: 600; }",
      ".dsh-memory-notice { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; }",
      ".dsh-memory-section-title { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; font-weight: 500; }",
      ".dsh-memory-results { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; }",
      ".dsh-memory-result { display: block; box-sizing: border-box; width: 100%; margin: 0; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; text-align: left; cursor: pointer; }",
      ".dsh-memory-result:hover { background: var(--dsw-alias-interactive-bg-hover); border-color: var(--dsw-alias-border-l3); }",
      ".dsh-memory-result-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }",
      ".dsh-memory-result-title { min-width: 0; font-size: 13px; line-height: 19px; font-weight: 600; overflow-wrap: anywhere; }",
      ".dsh-memory-result-when { flex: none; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; white-space: nowrap; }",
      ".dsh-memory-snippet { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; white-space: pre-wrap; }",
      ".dsh-memory-mark { padding: 0 1px; border-radius: 2px; background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); font-weight: 600; }",
      ".dsh-memory-foot { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; }",
      ".dsh-memory-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }",
      ".dsh-memory-stack { display: flex; flex-direction: column; gap: 10px; }",
      ".dsh-memory-card { box-sizing: border-box; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: transparent; }",
      ".dsh-memory-card.is-candidate { border-style: dashed; }",
      ".dsh-memory-card-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }",
      ".dsh-memory-chip { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 999px; background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 16px; }",
      ".dsh-memory-card-text { margin: 6px 0 0; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 19px; overflow-wrap: anywhere; white-space: pre-wrap; }",
      ".dsh-memory-source { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; overflow-wrap: anywhere; }",
      ".dsh-memory-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }",
      ".dsh-memory-small-btn { appearance: none; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); padding: 2px 10px; font: inherit; font-size: 11px; line-height: 20px; cursor: pointer; }",
      ".dsh-memory-small-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l3); }",
      ".dsh-memory-small-btn:disabled { opacity: .42; cursor: default; }",
      ".dsh-memory-memform { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }",
      ".dsh-memory-form-title { margin: 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; font-weight: 600; }",
      ".dsh-memory-textarea { box-sizing: border-box; width: 100%; min-height: 64px; resize: vertical; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 18px; }",
      ".dsh-memory-form-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }",
      ".dsh-memory-select { height: 30px; padding: 0 6px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; }",
      ".dsh-memory-form-input { box-sizing: border-box; flex: 1; min-width: 150px; height: 30px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; }",
      ".dsh-memory-check { display: inline-flex; align-items: center; gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; cursor: pointer; }",
      ".dsh-memory-episodes { border-top: 1px solid var(--dsw-alias-border-l2); padding-top: 8px; }",
      ".dsh-memory-episodes summary { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; cursor: pointer; }",
      ".dsh-memory-episode { padding: 6px 0; border-top: 1px solid var(--dsw-alias-border-l2); }",
      ".dsh-memory-episode-text { margin: 2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; white-space: pre-wrap; overflow-wrap: anywhere; }",
      ".dsh-memory-scope { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }",
      ".dsh-memory-scope-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 10px; }",
      ".dsh-memory-scope-text { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }",
      ".dsh-memory-scope-note { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; }",
      ".dsh-memory-excluded { border-top: 1px solid var(--dsw-alias-border-l2); padding-top: 6px; }",
      ".dsh-memory-excluded summary { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; cursor: pointer; }",
      ".dsh-memory-excluded-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 0 0; }",
      ".dsh-memory-pets { display: flex; flex-direction: column; gap: 6px; border-top: 1px solid var(--dsw-alias-border-l2); padding-top: 8px; }",
      ".dsh-memory-section-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 10px; }",
      ".dsh-memory-section-head .dsh-memory-actions { margin-top: 0; }",
      ".dsh-memory-trash { border-top: 1px solid var(--dsw-alias-border-l2); padding-top: 8px; }",
      ".dsh-memory-trash summary { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; cursor: pointer; }",
      ".dsh-memory-unified-item { box-sizing: border-box; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: transparent; }",
      ".dsh-memory-unified-item .dsh-memory-result-head { align-items: center; justify-content: flex-start; flex-wrap: wrap; gap: 6px 8px; }",
      ".dsh-memory-unified-item .dsh-memory-result-title { flex: 1 1 160px; }",
      ".dsh-memory-unified-item .dsh-memory-result-when { margin-left: auto; }",
      ".dsh-memory-source-counts { display: flex; flex-wrap: wrap; gap: 6px; }",
      ".dsh-memory-source-chip { font-weight: 600; }",
      "@media (max-width: 460px) { .dsh-memory-overlay { padding: 0; } .dsh-memory-dialog { width: 100vw; height: 100dvh; max-height: none; border-radius: 0; padding: 12px; gap: 10px; } }",
    ].join("\n");

    function serviceOf(host, name) {
      if (!host || typeof host.get !== "function") return null;
      try { return host.get(name) || null; } catch { return null; }
    }

    function formatWhen(ms) {
      if (!Number.isFinite(ms)) return "";
      try {
        const date = new Date(ms);
        const now = new Date();
        const sameYear = date.getFullYear() === now.getFullYear();
        return date.toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { year: "numeric", month: "short", day: "numeric" });
      } catch { return ""; }
    }

    function shortenText(value, max) {
      const text = String(value || "");
      return text.length <= max ? text : text.slice(0, max - 1) + "…";
    }

    function routeUrl(route) {
      try { return new URL("dsh-memory-book/" + route, document.baseURI).toString(); }
      catch { return "dsh-memory-book/" + route; }
    }

    async function postJson(route, body, signal) {
      const response = await fetch(routeUrl(route), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
      let payload = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok || !payload || payload.ok !== true) {
        const error = new Error(payload && payload.error ? payload.error : "request failed");
        error.status = response.status;
        error.code = payload && payload.code ? payload.code : undefined;
        throw error;
      }
      return payload;
    }

    function highlightText(text, query) {
      const value = String(text || "");
      const needle = String(query || "").trim();
      if (needle === "") return value;
      const lower = value.toLowerCase();
      const lowerNeedle = needle.toLowerCase();
      const parts = [];
      let from = 0;
      let at = -1;
      while ((at = lower.indexOf(lowerNeedle, from)) !== -1) {
        if (at > from) parts.push(value.slice(from, at));
        parts.push(h("mark", { key: "mark-" + parts.length, className: "dsh-memory-mark" }, value.slice(at, at + needle.length)));
        from = at + needle.length;
      }
      if (parts.length === 0) return value;
      if (from < value.length) parts.push(value.slice(from));
      return parts;
    }

    function RecallIcon() {
      return h("svg", { viewBox: "0 0 36 36", width: 14, height: 14, fill: "none", className: "dsh-memory-trigger-icon", "aria-hidden": true, focusable: "false" },
        h("path", { d: "M7 10.2c3.2-.9 6.4-.4 9.3 1.5v15.1c-2.9-1.9-6.1-2.4-9.3-1.5V10.2Zm22 0c-3.2-.9-6.4-.4-9.3 1.5v15.1c2.9-1.9 6.1-2.4 9.3-1.5V10.2Z", stroke: "currentColor", strokeWidth: 1.8, strokeLinejoin: "round" }),
        h("circle", { cx: 25.1, cy: 25.1, r: 4.4, fill: "none", stroke: "currentColor", strokeWidth: 1.8 }),
        h("path", { d: "m28.5 28.5 3.1 3.1", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" }),
      );
    }

    function MemoryDock({ t, host, sessionId }) {
      const [open, setOpen] = useState(false);
      const [tab, setTab] = useState("memory");
      const [query, setQuery] = useState("");
      const [results, setResults] = useState(null);
      const [searching, setSearching] = useState(false);
      const [error, setError] = useState(null);
      const [searchedQuery, setSearchedQuery] = useState("");
      const [hasMore, setHasMore] = useState(false);
      const [, setListTick] = useState(0);
      const [memoryQuery, setMemoryQuery] = useState("");
      const [memoryEntries, setMemoryEntries] = useState(null);
      const [memoryStats, setMemoryStats] = useState(null);
      const [memoryEpisodes, setMemoryEpisodes] = useState([]);
      const [memoryIntegration, setMemoryIntegration] = useState(null);
      const [memoryHealth, setMemoryHealth] = useState(null);
      const [healthLoading, setHealthLoading] = useState(false);
      const [workbench, setWorkbench] = useState(null);
      const [workbenchBusy, setWorkbenchBusy] = useState(false);
      const [sourceFeedback, setSourceFeedback] = useState({});
      const [sourceFeedbackBusy, setSourceFeedbackBusy] = useState(false);
      const [capturingId, setCapturingId] = useState(null);
      const [affectRecords, setAffectRecords] = useState([]);
      const [affectSummary, setAffectSummary] = useState(null);
      const [affectLoading, setAffectLoading] = useState(false);
      const [affectBusy, setAffectBusy] = useState(false);
      const [affectError, setAffectError] = useState(null);
      const [affectNotice, setAffectNotice] = useState(null);
      const [confirmClearAffect, setConfirmClearAffect] = useState(false);
      const [petProfiles, setPetProfiles] = useState([]);
      const [petAffectStatus, setPetAffectStatus] = useState(null);
      const [affectHistory, setAffectHistory] = useState([]);
      const [petPreviewQuery, setPetPreviewQuery] = useState("");
      const [petPreview, setPetPreview] = useState(null);
      const [petPreviewBusy, setPetPreviewBusy] = useState(false);
      const [petPreviewError, setPetPreviewError] = useState(null);
      const [confirmClearAffectHistory, setConfirmClearAffectHistory] = useState(false);
      const [petAffectOpen, setPetAffectOpen] = useState(false);
      const [petAffectPetId, setPetAffectPetId] = useState("");
      const [petAffectTargetType, setPetAffectTargetType] = useState("memory");
      const [petAffectMemoryId, setPetAffectMemoryId] = useState("");
      const [petAffectSalience, setPetAffectSalience] = useState(4);
      const [affectOwnerFilter, setAffectOwnerFilter] = useState("all");
      const [petAffectTags, setPetAffectTags] = useState("warm");
      const [petAffectNote, setPetAffectNote] = useState("");
      const [exclusions, setExclusions] = useState({ sessions: [], pets: [] });
      const [memoryLoading, setMemoryLoading] = useState(false);
      const [memoryError, setMemoryError] = useState(null);
      const [memoryNotice, setMemoryNotice] = useState(null);
      const [memoryBusy, setMemoryBusy] = useState(false);
      const [formOpen, setFormOpen] = useState(false);
      const [editingId, setEditingId] = useState(null);
      const [formText, setFormText] = useState("");
      const [formKind, setFormKind] = useState("fact");
      const [formScope, setFormScope] = useState("user");
      const [formPinned, setFormPinned] = useState(false);
      const [confirmForgetId, setConfirmForgetId] = useState(null);
      const [memoryTrash, setMemoryTrash] = useState([]);
      const [trashRetentionDays, setTrashRetentionDays] = useState(30);
      const [confirmBulkAction, setConfirmBulkAction] = useState(null);
      const [confirmTrashClear, setConfirmTrashClear] = useState(false);
      const [unifiedQuery, setUnifiedQuery] = useState("");
      const [unifiedResults, setUnifiedResults] = useState(null);
      const [unifiedSearching, setUnifiedSearching] = useState(false);
      const [unifiedError, setUnifiedError] = useState(null);
      const [unifiedSearchedQuery, setUnifiedSearchedQuery] = useState("");
      const [unifiedMeta, setUnifiedMeta] = useState(null);
      const [conflicts, setConflicts] = useState(null);
      const [conflictsBusy, setConflictsBusy] = useState(false);
      const [conflictsError, setConflictsError] = useState(null);
      const [consolidatingId, setConsolidatingId] = useState(null);
      const triggerRef = useRef(null);
      const dialogRef = useRef(null);
      const overlayRef = useRef(null);
      const inputRef = useRef(null);
      const wasOpenRef = useRef(false);
      const abortRef = useRef(null);
      const memoryAbortRef = useRef(null);
      const workbenchAbortRef = useRef(null);
      const fileInputRef = useRef(null);
      const titleId = "dsh-memory-title-" + String(useId()).replace(/[^a-zA-Z0-9_-]/g, "");

      const closeDialog = () => {
        if (abortRef.current) abortRef.current.abort();
        abortRef.current = null;
        if (memoryAbortRef.current) memoryAbortRef.current.abort();
        memoryAbortRef.current = null;
        if (workbenchAbortRef.current) workbenchAbortRef.current.abort();
        workbenchAbortRef.current = null;
        setWorkbenchBusy(false);
        setSourceFeedbackBusy(false);
        setAffectBusy(false);
        setAffectLoading(false);
        setAffectNotice(null);
        setConfirmClearAffect(false);
        setCapturingId(null);
        setSearching(false);
        setUnifiedSearching(false);
        setMemoryLoading(false);
        setMemoryBusy(false);
        setFormOpen(false);
        setEditingId(null);
        setConfirmForgetId(null);
        setMemoryNotice(null);
        setOpen(false);
      };

      useEffect(() => { return () => { if (abortRef.current) abortRef.current.abort(); if (memoryAbortRef.current) memoryAbortRef.current.abort(); if (workbenchAbortRef.current) workbenchAbortRef.current.abort(); }; }, []);
      useEffect(() => {
        if (!open) return undefined;
        const sessions = serviceOf(host, "sessions");
        if (!sessions || !sessions.list || typeof sessions.list.subscribe !== "function") return undefined;
        return sessions.list.subscribe(() => setListTick(value => value + 1));
      }, [open, host]);
      useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (event) => {
          if (event.key === "Escape") { event.preventDefault(); closeDialog(); return; }
          if (event.key !== "Tab") return;
          const root = dialogRef.current;
          if (!root) return;
          const items = Array.from(root.querySelectorAll("button:not([disabled]):not([tabindex='-1']), input:not([disabled]):not([tabindex='-1']), select:not([disabled]):not([tabindex='-1']), textarea:not([disabled]):not([tabindex='-1']), a[href]"));
          if (items.length === 0) { event.preventDefault(); return; }
          const first = items[0];
          const last = items[items.length - 1];
          const active = document.activeElement;
          const outside = active === root || !root.contains(active);
          if (event.shiftKey) {
            if (active === first || outside) { event.preventDefault(); last.focus(); }
          } else if (active === last || outside) {
            event.preventDefault();
            first.focus();
          }
        };
        document.addEventListener("keydown", onKeyDown, true);
        return () => document.removeEventListener("keydown", onKeyDown, true);
      }, [open]);
      useEffect(() => {
        if (!open) return undefined;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const overlay = overlayRef.current;
        const siblings = overlay
          ? Array.from(document.body.children).filter((element) => element !== overlay && !element.contains(overlay) && !["SCRIPT", "STYLE", "LINK"].includes(element.tagName))
          : [];
        const previousInert = siblings.map((element) => element.inert === true);
        for (const element of siblings) element.inert = true;
        return () => {
          document.body.style.overflow = previousOverflow;
          siblings.forEach((element, i) => { element.inert = previousInert[i]; });
        };
      }, [open]);
      useEffect(() => {
        if (open) {
          wasOpenRef.current = true;
          const input = inputRef.current;
          if (input) input.focus();
          else if (dialogRef.current) dialogRef.current.focus();
        } else if (wasOpenRef.current) {
          wasOpenRef.current = false;
          if (triggerRef.current) triggerRef.current.focus();
        }
      }, [open]);

      let listSnapshot = null;
      const sessionsService = serviceOf(host, "sessions");
      try { listSnapshot = sessionsService && sessionsService.list ? sessionsService.list.getSnapshot() : null; } catch { listSnapshot = null; }
      const byId = listSnapshot && listSnapshot.byId ? listSnapshot.byId : {};
      // 子代理与侧栏/面板专用会话都不属于用户可浏览的普通会话。后者包括
      // dsh-companion 的隐藏日常对话；它们应只在伴侣面板出现，不在回忆册的
      // 最近会话和会话原文检索结果里重新冒出来。
      const isHiddenSession = (id) => { const row = byId[id]; return !!row && (row.origin === "subagent" || row.origin === "side"); };
      const recent = [];
      if (listSnapshot && Array.isArray(listSnapshot.ids)) {
        for (const id of listSnapshot.ids) {
          const row = byId[id];
          if (row && !row.blank && row.origin !== "subagent" && row.origin !== "side") recent.push(row);
        }
        recent.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        recent.splice(6);
      }
      const visibleResults = Array.isArray(results) ? results.filter((item) => !isHiddenSession(item.sessionId)) : [];
      const shownResults = visibleResults.slice(0, 30);
      const moreResults = hasMore || visibleResults.length > shownResults.length;

      const applyMemorySnapshot = (payload) => {
        if (Array.isArray(payload.entries)) setMemoryEntries(payload.entries);
        if (payload.stats) setMemoryStats(payload.stats);
        if (Array.isArray(payload.episodes)) setMemoryEpisodes(payload.episodes);
        if (payload.integration) setMemoryIntegration(payload.integration);
        if (payload.health) {
          setMemoryHealth(payload.health);
          if (payload.health.sourceFeedback && typeof payload.health.sourceFeedback === "object") setSourceFeedback(payload.health.sourceFeedback);
        }
        if (payload.exclusions) setExclusions(payload.exclusions);
        if (Array.isArray(payload.trash)) setMemoryTrash(payload.trash);
        if (Number.isFinite(payload.trashRetentionDays)) setTrashRetentionDays(payload.trashRetentionDays);
        setConflicts(null);
      };

      const callMemoryApi = async (action, fields, signal) => {
        return postJson("memory", Object.assign({ action, sessionId: typeof sessionId === "string" ? sessionId : "" }, fields || {}), signal);
      };

      const loadMemories = async (value) => {
        const term = String(value === undefined ? memoryQuery : value).slice(0, 200);
        if (memoryAbortRef.current) memoryAbortRef.current.abort();
        const controller = new AbortController();
        memoryAbortRef.current = controller;
        setMemoryLoading(true);
        setMemoryError(null);
        try {
          const payload = await callMemoryApi("list", { query: term }, controller.signal);
          if (controller.signal.aborted) return;
          applyMemorySnapshot(payload);
        } catch (loadError) {
          if (controller.signal.aborted) return;
          setMemoryError(t("memory.loadFailed"));
        } finally {
          if (memoryAbortRef.current === controller) {
            memoryAbortRef.current = null;
            setMemoryLoading(false);
          }
        }
      };

      useEffect(() => {
        if (!open || (tab !== "memory" && tab !== "affect")) return undefined;
        void loadMemories(memoryQuery);
        return () => { if (memoryAbortRef.current) { memoryAbortRef.current.abort(); memoryAbortRef.current = null; } };
      }, [open, tab]);

      const runSearch = async (value) => {
        const term = String(value === undefined ? query : value).trim();
        if (term === "") {
          setError(t("search.emptyQuery"));
          setResults(null);
          setSearchedQuery("");
          setHasMore(false);
          return;
        }
        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        setSearching(true);
        setError(null);
        setResults(null);
        setSearchedQuery(term);
        setHasMore(false);
        try {
          if (typeof fetch !== "function" || typeof document === "undefined") {
            setError(t("search.unavailable"));
            setResults([]);
            return;
          }
          const response = await fetch(routeUrl("search"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query: term, limit: 30 }),
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          let payload = null;
          try { payload = await response.json(); } catch { payload = null; }
          if (!response.ok || !payload || payload.ok !== true) {
            setError(t(response.status === 404 ? "search.unavailable" : "search.failed"));
            setResults([]);
            return;
          }
          setResults(Array.isArray(payload.items) ? payload.items : []);
          setHasMore(!!payload.hasMore);
        } catch (searchError) {
          if (controller.signal.aborted) return;
          setError(t("search.failed"));
          setResults([]);
        } finally {
          if (abortRef.current === controller) {
            abortRef.current = null;
            setSearching(false);
          }
        }
      };

      const runUnifiedSearch = async (value) => {
        const term = String(value === undefined ? unifiedQuery : value).trim();
        if (term === "") {
          setUnifiedError(t("unified.emptyQuery"));
          setUnifiedResults(null);
          setUnifiedMeta(null);
          setUnifiedSearchedQuery("");
          return;
        }
        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        setUnifiedSearching(true);
        setUnifiedError(null);
        setUnifiedResults(null);
        setUnifiedSearchedQuery(term);
        setUnifiedMeta(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("unified", { query: term, limit: 30 }, controller.signal);
          if (controller.signal.aborted) return;
          if (payload.sourceFeedback && typeof payload.sourceFeedback === "object") setSourceFeedback(payload.sourceFeedback);
          setUnifiedResults(Array.isArray(payload.items) ? payload.items : []);
          setUnifiedMeta({
            counts: payload.counts || {},
            sources: payload.sources || {},
            errors: Array.isArray(payload.errors) ? payload.errors : [],
            workspace: payload.workspace || null,
            timelineTrees: payload.timelineTrees || 0,
            tookMs: payload.tookMs || 0,
          });
        } catch (unifiedSearchError) {
          if (controller.signal.aborted) return;
          setUnifiedError(t("unified.failed"));
          setUnifiedResults([]);
        } finally {
          if (abortRef.current === controller) {
            abortRef.current = null;
            setUnifiedSearching(false);
          }
        }
      };

      const openSession = (sessionId) => {
        const workspace = serviceOf(host, "uiWorkspace");
        if (!workspace || typeof workspace.openSession !== "function") {
          setMemoryError(t("open.unavailable"));
          setError(t("open.unavailable"));
          return;
        }
        try {
          workspace.openSession(sessionId);
          closeDialog();
        } catch (openError) {
          setMemoryError(t("open.unavailable"));
          setError(t("open.unavailable"));
        }
      };

      const openNewMemoryForm = () => {
        setEditingId(null);
        setFormText("");
        setFormKind("fact");
        setFormScope("user");
        setFormPinned(false);
        setFormOpen(true);
        setMemoryError(null);
        setMemoryNotice(null);
        setConfirmForgetId(null);
      };
      const beginEditMemory = (entry) => {
        setEditingId(entry.id);
        setFormText(entry.text);
        setFormKind(entry.kind);
        setFormScope(entry.scope);
        setFormPinned(entry.pinned === true);
        setFormOpen(true);
        setMemoryError(null);
        setMemoryNotice(null);
        setConfirmForgetId(null);
      };
      const cancelMemoryForm = () => { setFormOpen(false); setEditingId(null); setMemoryError(null); };

      const saveMemoryForm = async () => {
        const text = formText.trim();
        if (text === "") { setMemoryError(t("memory.form.textRequired")); return; }
        const scope = formScope.trim() || "user";
        if (!/^(user|global|(?:pet|workspace):[^\s]{1,100})$/.test(scope)) { setMemoryError(t("memory.form.scopeInvalid")); return; }
        if (memoryBusy) return;
        const wasEditing = editingId !== null;
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          let payload;
          if (wasEditing) {
            payload = await callMemoryApi("update", { id: editingId, patch: { text, kind: formKind, scope, pinned: formPinned } });
          } else {
            payload = await callMemoryApi("remember", { text, kind: formKind, scope, pinned: formPinned });
          }
          applyMemorySnapshot(payload);
          setFormOpen(false);
          setEditingId(null);
          setConfirmForgetId(null);
          const redacted = !wasEditing && payload.rememberResult && payload.rememberResult.redacted === true;
          setMemoryNotice(t(redacted ? "memory.redactedSaved" : wasEditing ? "memory.saved" : "memory.created"));
        } catch (saveError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const updateMemory = async (id, patch, noticeKey) => {
        if (memoryBusy) return;
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("update", { id, patch });
          applyMemorySnapshot(payload);
          const warnings = Array.isArray(payload.conflictWarnings) ? payload.conflictWarnings : [];
          if (warnings.length > 0) {
            setConflicts(warnings);
            setMemoryNotice(t("memory.conflicts.afterConfirm", { count: warnings.length }));
          } else {
            setMemoryNotice(t(noticeKey || "memory.saved"));
          }
        } catch (updateError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const forgetMemory = async (id, skipConfirm) => {
        if (memoryBusy) return;
        if (!skipConfirm && confirmForgetId !== id) { setConfirmForgetId(id); setMemoryNotice(null); return; }
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("forget", { id });
          applyMemorySnapshot(payload);
          setConfirmForgetId(null);
          setEditingId(current => current === id ? null : current);
          setMemoryNotice(t("memory.forgotten"));
        } catch (forgetError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const forgetEpisode = async (id) => {
        if (memoryBusy) return;
        if (confirmForgetId !== id) { setConfirmForgetId(id); setMemoryNotice(null); return; }
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("forgetEpisode", { id });
          applyMemorySnapshot(payload);
          setConfirmForgetId(null);
          setMemoryNotice(t("memory.episodeForgotten"));
        } catch (forgetError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const setScopeExclusion = async (kind, id, excluded) => {
        if (memoryBusy || typeof id !== "string" || id === "") return;
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("setExclusion", { kind, id, excluded });
          applyMemorySnapshot(payload);
          let noticeKey;
          if (kind === "session") noticeKey = excluded ? "memory.sessionExcludedNotice" : "memory.sessionIncludedNotice";
          else if (id === "*") noticeKey = excluded ? "memory.allPetsExcludedNotice" : "memory.allPetsIncludedNotice";
          else noticeKey = excluded ? "memory.petExcludedNotice" : "memory.petIncludedNotice";
          setMemoryNotice(t(noticeKey));
          setConfirmForgetId(null);
        } catch (scopeError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const restoreTrashItem = async (id) => {
        if (memoryBusy) return;
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("restore", { id });
          applyMemorySnapshot(payload);
          const result = payload.restoredResult;
          const key = result && result.merged ? "memory.trash.restoredMerged" : result && result.restored === false ? "memory.trash.alreadyPresent" : "memory.trash.restored";
          setMemoryNotice(t(key));
        } catch (restoreError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const clearTrash = async () => {
        if (memoryBusy) return;
        if (!confirmTrashClear) { setConfirmTrashClear(true); setMemoryNotice(null); return; }
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("purgeTrash", { all: true });
          applyMemorySnapshot(payload);
          setConfirmTrashClear(false);
          setMemoryNotice(t("memory.trash.cleared"));
        } catch (trashError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const reviewCandidates = async (decision) => {
        if (memoryBusy) return;
        if (confirmBulkAction !== decision) { setConfirmBulkAction(decision); setMemoryNotice(null); return; }
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("bulkCandidates", { decision });
          applyMemorySnapshot(payload);
          setConfirmBulkAction(null);
          const warnings = Array.isArray(payload.conflictWarnings) ? payload.conflictWarnings : [];
          if (warnings.length > 0) {
            setConflicts(warnings);
            setMemoryNotice(t("memory.conflicts.afterConfirm", { count: warnings.length }));
          } else {
            setMemoryNotice(t(decision === "confirm" ? "memory.candidate.bulkConfirmed" : "memory.candidate.bulkIgnored", { count: payload.changed || 0 }));
          }
        } catch (bulkError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const exportMemories = async () => {
        if (memoryBusy) return;
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("export", { includeTrash: false });
          const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = "memory-book-export-" + new Date().toISOString().slice(0, 10) + ".json";
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          URL.revokeObjectURL(url);
          setMemoryNotice(t("memory.backup.exported"));
        } catch (exportError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const importMemories = async (event) => {
        const input = event.target;
        const file = input.files && input.files[0];
        if (!file || memoryBusy) return;
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const data = JSON.parse(await file.text());
          const payload = await callMemoryApi("import", { mode: "merge", data });
          applyMemorySnapshot(payload);
          const result = payload.importResult || { entries: {}, episodes: {} };
          setMemoryNotice(t("memory.backup.imported", {
            entries: (result.entries.added || 0) + (result.entries.merged || 0),
            episodes: result.episodes.added || 0,
          }));
        } catch (importError) {
          setMemoryError(t("memory.backup.importError"));
        } finally {
          setMemoryBusy(false);
          try { input.value = ""; } catch { /* ignore */ }
        }
      };

      const findConflicts = async () => {
        if (conflictsBusy || memoryBusy) return;
        setConflictsBusy(true);
        setConflictsError(null);
        try {
          const payload = await callMemoryApi("conflicts", { limit: 10 });
          setConflicts(Array.isArray(payload.proposals) ? payload.proposals : []);
        } catch (conflictError) {
          setConflictsError(t("memory.conflicts.failed"));
          setConflicts([]);
        } finally {
          setConflictsBusy(false);
        }
      };

      const createConsolidation = async (proposal) => {
        if (!proposal || consolidatingId || memoryBusy) return;
        setConsolidatingId(proposal.id);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("createConsolidation", {
            entryIds: proposal.entryIds,
            ...(typeof proposal.suggestedText === "string" && proposal.suggestedText !== "" ? { text: proposal.suggestedText } : {}),
          });
          applyMemorySnapshot(payload);
          setConflicts(null);
          setMemoryNotice(t("memory.conflicts.created"));
        } catch (consolidationError) {
          setMemoryError(t("memory.conflicts.createFailed"));
        } finally {
          setConsolidatingId(null);
        }
      };

      const submitFeedback = async (id, value) => {
        if (memoryBusy) return;
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("feedback", { id, value });
          applyMemorySnapshot(payload);
          setMemoryNotice(t("memory.feedback.saved"));
        } catch (feedbackError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const refreshHealth = async () => {
        if (healthLoading) return;
        setHealthLoading(true);
        try {
          const payload = await callMemoryApi("health");
          if (payload && payload.health) {
            setMemoryHealth(payload.health);
            if (payload.health.sourceFeedback && typeof payload.health.sourceFeedback === "object") setSourceFeedback(payload.health.sourceFeedback);
          }
        } catch (healthError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setHealthLoading(false);
        }
      };

      const loadWorkbench = async () => {
        if (workbenchAbortRef.current) workbenchAbortRef.current.abort();
        const controller = new AbortController();
        workbenchAbortRef.current = controller;
        setWorkbenchBusy(true);
        try {
          const payload = await callMemoryApi("workbench", {}, controller.signal);
          if (!controller.signal.aborted) setWorkbench(payload);
        } catch (workbenchError) {
          if (!controller.signal.aborted) setWorkbench(null);
        } finally {
          if (workbenchAbortRef.current === controller) {
            workbenchAbortRef.current = null;
            setWorkbenchBusy(false);
          }
        }
      };

      const purgeExpiredTrash = async () => {
        if (memoryBusy) return;
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("purgeTrash", { expiredOnly: true });
          applyMemorySnapshot(payload);
          setMemoryNotice(t("memory.workbench.purged", { count: payload.removed || 0 }));
        } catch (purgeError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const archiveStaleMemories = async () => {
        if (memoryBusy) return;
        const days = workbench && workbench.stale && Number.isInteger(workbench.stale.archiveDays) ? workbench.stale.archiveDays : 180;
        setMemoryBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("lifecycle", { archiveDays: days, purgeExpiredTrash: false });
          applyMemorySnapshot(payload);
          setMemoryNotice(t("memory.workbench.archived", { count: payload.lifecycleResult ? payload.lifecycleResult.archived || 0 : 0 }));
        } catch (archiveError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setMemoryBusy(false);
        }
      };

      const submitSourceFeedback = async (source, value) => {
        if (sourceFeedbackBusy) return;
        setSourceFeedbackBusy(true);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("sourceFeedback", { source, value });
          if (payload.sourceFeedback && typeof payload.sourceFeedback === "object") setSourceFeedback(payload.sourceFeedback);
          setMemoryNotice(t("unified.sourceFeedback.saved", { source: sourceLabelOf(source) }));
        } catch (feedbackError) {
          setMemoryError(t("memory.actionError"));
        } finally {
          setSourceFeedbackBusy(false);
        }
      };

      const saveUnifiedResult = async (item) => {
        const itemKey = item.id || (item.source + ":" + (item.title || ""));
        if (capturingId || memoryBusy) return;
        setCapturingId(itemKey);
        setMemoryError(null);
        setMemoryNotice(null);
        try {
          const payload = await callMemoryApi("saveSearchResult", { item });
          applyMemorySnapshot(payload);
          const created = payload.captureResult && payload.captureResult.created === true;
          setMemoryNotice(t(created ? "unified.capture.created" : "unified.capture.existing"));
        } catch (captureError) {
          setMemoryError(t("unified.capture.failed"));
        } finally {
          setCapturingId(null);
        }
      };

      const loadAffect = async () => {
        setAffectLoading(true);
        setAffectError(null);
        setAffectNotice(null);
        try {
          const payload = await callMemoryApi("listAffect", {});
          setAffectRecords(Array.isArray(payload.affect) ? payload.affect : []);
          if (payload.affectSummary) setAffectSummary(payload.affectSummary);
        } catch (affectLoadError) {
          setAffectError(t("affect.loadFailed"));
        }
        try {
          const profilePayload = await callMemoryApi("petProfiles", {});
          const profiles = Array.isArray(profilePayload.profiles) ? profilePayload.profiles : [];
          setPetProfiles(profiles);
          setPetAffectStatus(profilePayload.petAffect || null);
          setPetAffectPetId((current) => profiles.some((profile) => profile.id === current) ? current : ((profiles[0] && profiles[0].id) || ""));
        } catch (profileLoadError) {
          setPetProfiles([]);
          setPetAffectStatus(null);
        }
        try {
          const historyPayload = await callMemoryApi("affectHistory", { limit: 30 });
          setAffectHistory(Array.isArray(historyPayload.affectHistory) ? historyPayload.affectHistory : []);
        } catch (historyLoadError) {
          setAffectHistory([]);
        } finally {
          setAffectLoading(false);
        }
      };

      const forgetAffectRecord = async (id) => {
        if (affectBusy || memoryBusy) return;
        setAffectBusy(true);
        setAffectError(null);
        try {
          const payload = await callMemoryApi("forgetAffect", { id, source: "manual" });
          setAffectRecords((current) => current.filter((record) => record.id !== id));
          if (payload.affectSummary) setAffectSummary(payload.affectSummary);
          setConfirmClearAffect(false);
          setAffectNotice(t("affect.removed"));
        } catch (affectForgetError) {
          setAffectError(t("affect.loadFailed"));
        } finally {
          setAffectBusy(false);
        }
      };

      const pruneExpiredAffect = async () => {
        if (affectBusy || memoryBusy) return;
        setAffectBusy(true);
        setAffectError(null);
        try {
          const payload = await callMemoryApi("clearAffect", { expiredOnly: true, source: "manual" });
          await loadAffect();
          setAffectNotice(t("affect.pruned", { count: payload.removed || 0 }));
        } catch (affectPruneError) {
          setAffectError(t("affect.loadFailed"));
        } finally {
          setAffectBusy(false);
        }
      };

      const savePetAffect = async () => {
        if (affectBusy || memoryBusy) return;
        const profiles = Array.isArray(petProfiles) ? petProfiles : [];
        const petId = profiles.some((profile) => profile.id === petAffectPetId) ? petAffectPetId : ((profiles[0] && profiles[0].id) || "");
        const targetType = petAffectTargetType === "persona" ? "persona" : "memory";
        const targetId = allMemories.some((entry) => entry.id === petAffectMemoryId) ? petAffectMemoryId : ((allMemories[0] && allMemories[0].id) || "");
        if (!petId || (targetType === "memory" && !targetId)) {
          setAffectError(t("affect.pet.missing"));
          return;
        }
        const tags = petAffectTags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean).slice(0, 8);
        setAffectBusy(true);
        setAffectError(null);
        setAffectNotice(null);
        try {
          await callMemoryApi("markPetAffect", {
            petId,
            targetType,
            ...(targetType === "memory" ? { targetId } : {}),
            salience: petAffectSalience,
            tags,
            ...(petAffectNote.trim() !== "" ? { note: petAffectNote.trim() } : {}),
          });
          await loadAffect();
          setPetAffectOpen(false);
          setPetAffectNote("");
          setPetPreview(null);
          setAffectNotice(t("affect.pet.saved"));
        } catch (petAffectError) {
          setAffectError(t("affect.pet.saveFailed"));
        } finally {
          setAffectBusy(false);
        }
      };

      const editPetAffectRecord = (record) => {
        if (!record || typeof record.owner !== "string" || !record.owner.startsWith("pet:")) return;
        const petId = record.owner.slice(4);
        const profiles = Array.isArray(petProfiles) ? petProfiles : [];
        if (!profiles.some((profile) => profile.id === petId)) return;
        setPetAffectPetId(petId);
        setPetAffectTargetType(record.targetType === "persona" ? "persona" : "memory");
        setPetAffectMemoryId(record.targetType === "memory" ? (record.targetId || "") : "");
        setPetAffectSalience(Number.isFinite(record.salience) ? record.salience : 3);
        setPetAffectTags(Array.isArray(record.tags) ? record.tags.join(", ") : "");
        setPetAffectNote(typeof record.note === "string" ? record.note : "");
        setPetAffectOpen(true);
        setAffectError(null);
        setAffectNotice(null);
        setPetPreview(null);
      };

      const loadPetPreview = async () => {
        if (petPreviewBusy) return;
        const profiles = Array.isArray(petProfiles) ? petProfiles : [];
        const petId = profiles.some((profile) => profile.id === petAffectPetId) ? petAffectPetId : ((profiles[0] && profiles[0].id) || "");
        if (!petId) {
          setPetPreviewError(t("affect.preview.failed"));
          return;
        }
        setPetPreviewBusy(true);
        setPetPreviewError(null);
        try {
          const payload = await callMemoryApi("petAffectPreview", { petId, query: petPreviewQuery });
          setPetPreview(payload.preview || null);
        } catch (previewError) {
          setPetPreviewError(t("affect.preview.failed"));
          setPetPreview(null);
        } finally {
          setPetPreviewBusy(false);
        }
      };

      const clearAffectHistory = async () => {
        if (affectBusy || memoryBusy) return;
        if (!confirmClearAffectHistory) { setConfirmClearAffectHistory(true); return; }
        setAffectBusy(true);
        setAffectError(null);
        try {
          const payload = await callMemoryApi("clearAffectHistory", {});
          setAffectHistory([]);
          setConfirmClearAffectHistory(false);
          setAffectNotice(t("affect.history.cleared", { count: payload.removed || 0 }));
        } catch (historyClearError) {
          setAffectError(t("affect.loadFailed"));
        } finally {
          setAffectBusy(false);
        }
      };

      const clearAffectPartition = async () => {
        if (affectBusy || memoryBusy) return;
        if (!confirmClearAffect) { setConfirmClearAffect(true); setAffectNotice(null); return; }
        setAffectBusy(true);
        setAffectError(null);
        try {
          const payload = await callMemoryApi("clearAffect", { all: true, source: "manual" });
          setAffectRecords([]);
          if (payload.affectSummary) setAffectSummary(payload.affectSummary);
          setConfirmClearAffect(false);
          setAffectNotice(t("affect.cleared", { count: payload.removed || 0 }));
        } catch (affectClearError) {
          setAffectError(t("affect.loadFailed"));
        } finally {
          setAffectBusy(false);
        }
      };

      useEffect(() => {
        if (!open || tab !== "memory" || memoryEntries === null) return undefined;
        void loadWorkbench();
        return () => { if (workbenchAbortRef.current) { workbenchAbortRef.current.abort(); workbenchAbortRef.current = null; } };
      }, [open, tab, memoryEntries]);

      useEffect(() => {
        if (!open || tab !== "affect") return undefined;
        void loadAffect();
        return undefined;
      }, [open, tab, memoryEntries]);

      const titleOf = (row) => (row && (row.displayTitle || row.title)) || t("result.fallbackTitle");
      const sourceLabelOf = (source) => ["memory", "episode", "session", "workspace", "timeline"].includes(source) ? t("unified.source." + source) : String(source || "");
      const sourceText = (entry) => {
        const source = Array.isArray(entry.sources) ? entry.sources[0] : null;
        if (!source) return "";
        if (source.sessionId) return t("memory.sources.session", { id: shortenText(source.sessionId, 14) });
        if (source.petId) return t("memory.sources.pet", { pet: source.petId });
        if (source.note) return source.note;
        return t("memory.sources.manual");
      };
      const sourceSessionOf = (entry) => {
        if (!Array.isArray(entry.sources)) return "";
        const found = entry.sources.find((item) => item && typeof item.sessionId === "string" && item.sessionId !== "");
        return found ? found.sessionId : "";
      };
      const evidenceText = (evidence) => {
        if (!evidence || typeof evidence !== "object") return "";
        const bits = [evidence.source || "evidence"];
        if (evidence.title) bits.push(shortenText(evidence.title, 80));
        if (evidence.path) bits.push(evidence.path + (evidence.line ? ":" + evidence.line : ""));
        if (evidence.sessionId) bits.push("session " + shortenText(evidence.sessionId, 18) + (evidence.eventSeq !== undefined ? "#" + evidence.eventSeq : ""));
        if (evidence.treeId) bits.push("tree " + evidence.treeId);
        if (evidence.taskId) bits.push("task " + evidence.taskId);
        if (evidence.petId) bits.push("pet " + evidence.petId);
        if (evidence.refId && evidence.source === "memory") bits.push("ref " + shortenText(evidence.refId, 18));
        return bits.join(" · ");
      };
      const kindText = (kind) => t("memory.kind." + kind);
      const scopeText = (scope) => scope === "user" ? t("memory.scope.user") : scope;

      const allMemories = Array.isArray(memoryEntries) ? memoryEntries.filter((entry) => entry.status !== "archived") : [];
      const candidateMemories = allMemories.filter((entry) => entry.status === "candidate");
      const activeMemories = allMemories.filter((entry) => entry.status === "active");
      const statValues = memoryStats || { active: activeMemories.length, candidate: candidateMemories.length, pinned: activeMemories.filter((entry) => entry.pinned).length };
      const currentSessionId = typeof sessionId === "string" ? sessionId : "";
      const exclusionSessions = Array.isArray(exclusions.sessions) ? exclusions.sessions : [];
      const exclusionPets = Array.isArray(exclusions.pets) ? exclusions.pets : [];
      const currentSessionExcluded = currentSessionId !== "" && exclusionSessions.includes(currentSessionId);
      const currentSessionLabel = currentSessionId === "" ? t("memory.scope.currentUnknown") : (byId[currentSessionId] ? titleOf(byId[currentSessionId]) : shortenText(currentSessionId, 22));
      const excludedSessionRows = exclusionSessions.map((id) => ({ id, title: byId[id] ? titleOf(byId[id]) : shortenText(id, 22) }));
      const petSet = new Set(exclusionPets.filter((id) => id !== "*"));
      for (const episode of memoryEpisodes) if (episode && typeof episode.petId === "string" && episode.petId !== "") petSet.add(episode.petId);
      for (const entry of allMemories) {
        if (typeof entry.scope === "string" && entry.scope.startsWith("pet:")) { const petId = entry.scope.slice(4); if (petId !== "") petSet.add(petId); }
        for (const source of Array.isArray(entry.sources) ? entry.sources : []) {
          if (source && typeof source.petId === "string" && source.petId !== "") petSet.add(source.petId);
        }
      }
      const knownPetIds = [...petSet];
      const allPetsPaused = exclusionPets.includes("*");
      const someKnownPetsPaused = knownPetIds.some((id) => exclusionPets.includes(id));
      const petProviderRegistered = !!(memoryIntegration && memoryIntegration.petProviderRegistered);
      const petMemoryAvailable = petProviderRegistered || exclusionPets.length > 0 || knownPetIds.length > 0;
      const petGlobalStatus = allPetsPaused
        ? t("memory.scope.petsAllExcluded")
        : (someKnownPetsPaused ? t("memory.scope.petsSomeExcluded") : t("memory.scope.included"));
      const hiddenCount = Number(statValues.hiddenByExclusion) || 0;
      const trashCount = Number(statValues.trash) || memoryTrash.length;
      const archivedCount = Number(statValues.archived) || 0;
      const statsText = t("memory.stats", { active: statValues.active || 0, candidate: statValues.candidate || 0, pinned: statValues.pinned || 0 })
        + (hiddenCount > 0 ? " · " + t("memory.hiddenCount", { count: hiddenCount }) : "")
        + (archivedCount > 0 ? " · " + t("memory.archivedCount", { count: archivedCount }) : "")
        + (trashCount > 0 ? " · " + t("memory.trashCount", { count: trashCount }) : "");

      let rawBody = null;
      if (searching) {
        rawBody = h("p", { className: "dsh-memory-status", role: "status", "aria-live": "polite" }, t("search.searching"));
      } else if (error) {
        rawBody = h("p", { className: "dsh-memory-status is-error", role: "status", "aria-live": "polite" }, error);
      } else if (results !== null) {
        if (visibleResults.length === 0) {
          rawBody = h("p", { className: "dsh-memory-status", role: "status", "aria-live": "polite" }, t("search.empty"));
        } else {
          rawBody = h("div", { className: "dsh-memory-results" },
            h("p", { className: "dsh-memory-section-title", role: "status", "aria-live": "polite" }, t("search.found", { count: visibleResults.length })),
            h("ul", { className: "dsh-memory-results" },
              shownResults.map((item, index) => {
                const row = byId[item.sessionId];
                const title = (row && (row.displayTitle || row.title)) || item.title || t("result.fallbackTitle");
                const when = item.time || (row && row.updatedAt);
                return h("li", { key: item.sessionId + ":" + index },
                  h("button", {
                    type: "button",
                    className: "dsh-memory-result",
                    "aria-label": t("result.open", { title }),
                    onClick: () => openSession(item.sessionId),
                  },
                    h("span", { className: "dsh-memory-result-head" },
                      h("span", { className: "dsh-memory-result-title" }, title),
                      h("span", { className: "dsh-memory-result-when" }, formatWhen(when)),
                    ),
                    h("p", { className: "dsh-memory-snippet" }, item.snippet ? highlightText(item.snippet, searchedQuery) : t("result.noSnippet")),
                  ),
                );
              }),
            ),
            moreResults ? h("p", { className: "dsh-memory-foot" }, t("search.more")) : null,
          );
        }
      } else {
        rawBody = h("div", null,
          h("p", { className: "dsh-memory-section-title" }, t("recent.title")),
          recent.length === 0
            ? h("p", { className: "dsh-memory-status" }, t("recent.empty"))
            : h("ul", { className: "dsh-memory-results" },
                recent.map((row) => {
                  const title = titleOf(row);
                  return h("li", { key: row.id },
                    h("button", {
                      type: "button",
                      className: "dsh-memory-result",
                      "aria-label": t("result.open", { title }),
                      onClick: () => openSession(row.id),
                    },
                      h("span", { className: "dsh-memory-result-head" },
                        h("span", { className: "dsh-memory-result-title" }, title),
                        h("span", { className: "dsh-memory-result-when" }, formatWhen(row.updatedAt)),
                      ),
                    ),
                  );
                }),
              ),
        );
      }

      let unifiedBody = null;
      if (unifiedSearching) {
        unifiedBody = h("p", { className: "dsh-memory-status", role: "status", "aria-live": "polite" }, t("unified.searching"));
      } else if (unifiedError) {
        unifiedBody = h("p", { className: "dsh-memory-status is-error", role: "status", "aria-live": "polite" }, unifiedError);
      } else if (unifiedResults !== null) {
        if (unifiedResults.length === 0) {
          unifiedBody = h("p", { className: "dsh-memory-status", role: "status", "aria-live": "polite" }, t("unified.empty"));
        } else {
          const meta = unifiedMeta || {};
          const counts = meta.counts || {};
          const sourceInfo = meta.sources || {};
          const baseSourceOrder = ["memory", "session", "workspace", "timeline", "episode"];
          const sourceOrder = [...baseSourceOrder, ...Object.keys(counts).filter((source) => !baseSourceOrder.includes(source))];
          const notes = [];
          if (sourceInfo.workspace && sourceInfo.workspace.available && sourceInfo.workspace.root) {
            notes.push(t("unified.workspaceInfo", { root: sourceInfo.workspace.root, scanned: (meta.workspace && meta.workspace.scanned) || 0 }));
          }
          if (meta.workspace && meta.workspace.truncated) notes.push(t("unified.workspaceTruncated", { count: meta.workspace.scanned || 0 }));
          if (meta.errors && meta.errors.length > 0) {
            notes.push(t("unified.sourceErrors", { errors: meta.errors.map((entry) => t("unified.source." + entry.source) + ": " + entry.error).join("; ") }));
          }
          const feedbackSources = sourceOrder.filter((source) => (counts[source] || 0) > 0);
          unifiedBody = h("div", { className: "dsh-memory-stack" },
            memoryNotice ? h("p", { className: "dsh-memory-notice", role: "status" }, memoryNotice) : null,
            h("p", { className: "dsh-memory-section-title", role: "status", "aria-live": "polite" }, t("unified.found", { count: unifiedResults.length })),
            h("div", { className: "dsh-memory-source-counts" },
              sourceOrder.map((source) => h("span", { key: source, className: "dsh-memory-chip dsh-memory-source-chip" },
                sourceLabelOf(source) + " " + (counts[source] || 0))),
            ),
            notes.map((line, index) => h("p", { key: "unified-note-" + index, className: "dsh-memory-scope-note" }, line)),
            feedbackSources.length > 0 ? h("details", { className: "dsh-memory-trash" },
              h("summary", null, t("unified.sourceFeedback.title")),
              h("p", { className: "dsh-memory-scope-note" }, t("unified.sourceFeedback.hint")),
              feedbackSources.map((source) => {
                const record = sourceFeedback[source] || {};
                return h("div", { key: "source-feedback-" + source, className: "dsh-memory-actions" },
                  h("span", { className: "dsh-memory-chip" }, sourceLabelOf(source)),
                  h("button", { type: "button", className: "dsh-memory-small-btn", disabled: sourceFeedbackBusy, onClick: () => void submitSourceFeedback(source, "helpful") }, t("unified.sourceFeedback.helpful") + " " + (record.helpful || 0)),
                  h("button", { type: "button", className: "dsh-memory-small-btn", disabled: sourceFeedbackBusy, onClick: () => void submitSourceFeedback(source, "not_helpful") }, t("unified.sourceFeedback.notHelpful") + " " + (record.notHelpful || 0)),
                );
              }),
            ) : null,
            h("ul", { className: "dsh-memory-results" },
              unifiedResults.map((item, index) => {
                const itemMeta = item.meta || {};
                const sourceLabel = sourceLabelOf(item.source);
                const metaBits = [];
                if (item.source === "memory") {
                  if (itemMeta.kind) metaBits.push(kindText(itemMeta.kind));
                  if (itemMeta.scope) metaBits.push(scopeText(itemMeta.scope));
                  if (itemMeta.pinned) metaBits.push(t("memory.pinnedTag"));
                  if (Array.isArray(itemMeta.reasons) && itemMeta.reasons.length > 0) metaBits.push(itemMeta.reasons.join(" · "));
                } else if (item.source === "workspace") {
                  if (itemMeta.line) metaBits.push(t("unified.line", { line: itemMeta.line }));
                } else if (item.source === "timeline") {
                  if (itemMeta.treeTitle) metaBits.push(itemMeta.treeTitle);
                  if (itemMeta.taskId) metaBits.push(itemMeta.taskId);
                  if (itemMeta.status) metaBits.push(itemMeta.status);
                } else if (item.source === "episode") {
                  if (itemMeta.petId) metaBits.push(t("unified.pet", { pet: itemMeta.petId }));
                } else if (item.source === "session") {
                  if (itemMeta.date) metaBits.push(itemMeta.date);
                  if (itemMeta.seq !== null && itemMeta.seq !== undefined) metaBits.push("#" + itemMeta.seq);
                }
                const openId = item.sessionId || itemMeta.sessionId || "";
                const itemKey = item.id || (item.source + ":" + index);
                return h("li", { key: itemKey, className: "dsh-memory-unified-item" },
                  h("div", { className: "dsh-memory-result-head" },
                    h("span", { className: "dsh-memory-chip dsh-memory-source-chip" }, sourceLabel),
                    h("span", { className: "dsh-memory-result-title" }, item.title || t("result.fallbackTitle")),
                    item.time ? h("span", { className: "dsh-memory-result-when" }, formatWhen(item.time)) : null,
                  ),
                  item.snippet ? h("p", { className: "dsh-memory-snippet" }, highlightText(item.snippet, unifiedSearchedQuery)) : null,
                  metaBits.length > 0 ? h("p", { className: "dsh-memory-source" }, metaBits.join(" · ")) : null,
                  h("div", { className: "dsh-memory-actions" },
                    h("button", { type: "button", className: "dsh-memory-small-btn", disabled: capturingId === itemKey || memoryBusy, onClick: () => void saveUnifiedResult(item) },
                      capturingId === itemKey ? t("unified.capture.saving") : t("unified.capture")),
                    openId !== "" ? h("button", { type: "button", className: "dsh-memory-small-btn", onClick: () => openSession(openId) }, t("unified.openSession")) : null,
                  ),
                );
              }),
            ),
          );
        }
      }

      const renderMemoryCard = (entry) => {
        const candidate = entry.status === "candidate";
        const source = sourceText(entry);
        const sourceSession = sourceSessionOf(entry);
        const evidence = Array.isArray(entry.evidence) ? entry.evidence : [];
        const consolidates = Array.isArray(entry.consolidates) ? entry.consolidates : [];
        const evidenceSummary = [
          evidence.length > 0 ? t("memory.evidence.title", { count: evidence.length }) : "",
          consolidates.length > 0 ? t("memory.evidence.consolidated", { count: consolidates.length }) : "",
        ].filter(Boolean).join(" · ");
        const forgetLabel = confirmForgetId === entry.id ? t("memory.confirmForget") : t("memory.forget");
        const cardActions = [];
        if (candidate) {
          cardActions.push(h("button", { key: "confirm", type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => updateMemory(entry.id, { status: "active" }, "memory.confirmed") }, t("memory.confirm")));
          cardActions.push(h("button", { key: "edit", type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => beginEditMemory(entry) }, t("memory.edit")));
          cardActions.push(h("button", { key: "ignore", type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => forgetMemory(entry.id, true) }, t("memory.ignore")));
        } else {
          cardActions.push(h("button", { key: "pin", type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => updateMemory(entry.id, { pinned: !(entry.pinned === true) }, "memory.saved") }, entry.pinned ? t("memory.unpin") : t("memory.pin")));
          cardActions.push(h("button", { key: "edit", type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => beginEditMemory(entry) }, t("memory.edit")));
          cardActions.push(h("button", { key: "forget", type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => forgetMemory(entry.id) }, forgetLabel));
          const helpfulCount = entry.feedback && entry.feedback.helpful ? entry.feedback.helpful : 0;
          const notHelpfulCount = entry.feedback && entry.feedback.notHelpful ? entry.feedback.notHelpful : 0;
          cardActions.push(h("button", { key: "helpful", type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => void submitFeedback(entry.id, "helpful") }, t("memory.feedback.helpful") + (helpfulCount > 0 ? " " + helpfulCount : "")));
          cardActions.push(h("button", { key: "not-helpful", type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => void submitFeedback(entry.id, "not_helpful") }, t("memory.feedback.notHelpful") + (notHelpfulCount > 0 ? " " + notHelpfulCount : "")));
          if (sourceSession !== "") cardActions.push(h("button", { key: "source", type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => openSession(sourceSession) }, t("memory.sourceOpen")));
        }
        return h("li", { key: entry.id, className: "dsh-memory-card" + (candidate ? " is-candidate" : "") },
          h("div", { className: "dsh-memory-card-head" },
            h("span", { className: "dsh-memory-chip" }, kindText(entry.kind)),
            h("span", { className: "dsh-memory-chip" }, scopeText(entry.scope)),
            entry.pinned ? h("span", { className: "dsh-memory-chip" }, t("memory.pinnedTag")) : null,
            h("span", { className: "dsh-memory-result-when" }, formatWhen(entry.updatedAt)),
          ),
          h("p", { className: "dsh-memory-card-text" }, entry.text),
          source === "" ? null : h("p", { className: "dsh-memory-source" }, source),
          evidenceSummary === "" ? null : h("details", { className: "dsh-memory-trash" },
            h("summary", null, evidenceSummary),
            evidence.map((item, index) => h("div", { key: "evidence-" + index },
              h("p", { className: "dsh-memory-source" }, evidenceText(item)),
              item.quote ? h("p", { className: "dsh-memory-snippet" }, shortenText(item.quote, 280)) : null,
            )),
            consolidates.length > 0 ? h("p", { className: "dsh-memory-source" }, t("memory.evidence.consolidates", { ids: consolidates.join(", ") })) : null,
          ),
          h("div", { className: "dsh-memory-actions" }, cardActions),
        );
      };

      let memoryBody = null;
      if (memoryError) {
        memoryBody = h("p", { className: "dsh-memory-status is-error", role: "status", "aria-live": "polite" }, memoryError);
      } else if (memoryEntries === null) {
        memoryBody = h("p", { className: "dsh-memory-status", role: "status", "aria-live": "polite" }, t("memory.loading"));
      } else if (allMemories.length === 0) {
        const emptyText = memoryQuery.trim() === "" && hiddenCount > 0
          ? t("memory.emptyHidden", { count: hiddenCount })
          : t(memoryQuery.trim() === "" ? "memory.empty" : "memory.searchEmpty");
        memoryBody = h("p", { className: "dsh-memory-status", role: "status", "aria-live": "polite" }, emptyText);
      } else {
        const sections = [];
        if (candidateMemories.length > 0) {
          sections.push(h("div", { key: "candidates" },
            h("div", { className: "dsh-memory-section-head" },
              h("h3", { className: "dsh-memory-section-title" }, t("memory.section.candidates", { count: candidateMemories.length })),
              h("div", { className: "dsh-memory-actions" },
                h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => reviewCandidates("confirm") },
                  confirmBulkAction === "confirm" ? t("memory.candidate.confirmAllAgain") : t("memory.candidate.confirmAll")),
                h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => reviewCandidates("ignore") },
                  confirmBulkAction === "ignore" ? t("memory.candidate.ignoreAllAgain") : t("memory.candidate.ignoreAll")),
              ),
            ),
            h("ul", { className: "dsh-memory-results" }, candidateMemories.map(renderMemoryCard)),
          ));
        }
        if (activeMemories.length > 0) {
          sections.push(h("div", { key: "active" },
            h("h3", { className: "dsh-memory-section-title" }, t("memory.section.active", { count: activeMemories.length })),
            h("ul", { className: "dsh-memory-results" }, activeMemories.map(renderMemoryCard)),
          ));
        }
        if (sections.length === 0) {
          sections.push(h("p", { key: "none", className: "dsh-memory-status" }, t("memory.searchEmpty")));
        }
        memoryBody = h("div", { className: "dsh-memory-stack" }, sections);
      }

      if (memoryEpisodes.length > 0 && memoryEntries !== null) {
        memoryBody = h(React.Fragment, null,
          memoryBody,
          h("details", { className: "dsh-memory-episodes" },
            h("summary", null, t("memory.section.episodes", { count: memoryEpisodes.length })),
            memoryEpisodes.map((episode) => h("div", { key: episode.id, className: "dsh-memory-episode" },
              h("p", { className: "dsh-memory-result-when" }, formatWhen(episode.ts) + " · " + episode.petId),
              h("p", { className: "dsh-memory-episode-text" }, t("memory.episode.user", { text: shortenText(episode.userText, 360) })),
              h("p", { className: "dsh-memory-episode-text" }, t("memory.episode.pet", { text: shortenText(episode.replyText, 360) })),
              h("div", { className: "dsh-memory-actions" },
                h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => forgetEpisode(episode.id) },
                  confirmForgetId === episode.id ? t("memory.confirmForgetEpisode") : t("memory.forgetEpisode"))),
            )),
          ),
        );
      }

      if (memoryEntries !== null && (memoryTrash.length > 0 || trashCount > 0)) {
        memoryBody = h(React.Fragment, null,
          memoryBody,
          h("details", { className: "dsh-memory-trash" },
            h("summary", null, t("memory.trash.summary", { count: trashCount })),
            h("p", { className: "dsh-memory-scope-note" }, t("memory.trash.retention", { days: trashRetentionDays })),
            memoryTrash.length === 0
              ? h("p", { className: "dsh-memory-status" }, t("memory.trash.empty"))
              : memoryTrash.map((record) => {
                  const item = record.item || {};
                  const isEntry = record.kind === "entry";
                  const label = isEntry
                    ? shortenText(item.text || "", 360)
                    : t("memory.episode.user", { text: shortenText(item.userText || "", 220) });
                  return h("div", { key: record.kind + ":" + item.id, className: "dsh-memory-episode" },
                    h("p", { className: "dsh-memory-result-when" },
                      (isEntry ? t("memory.trash.entry") : t("memory.trash.episode")) + " · "
                      + t("memory.trash.deletedAt", { when: formatWhen(record.deletedAt) })
                      + (record.expired ? " · " + t("memory.trash.expired") : "")),
                    h("p", { className: "dsh-memory-episode-text" }, label),
                    h("div", { className: "dsh-memory-actions" },
                      h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => restoreTrashItem(item.id) }, t("memory.trash.restore")),
                    ),
                  );
                }),
            memoryTrash.length > 0 ? h("div", { className: "dsh-memory-actions" },
              h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: clearTrash },
                confirmTrashClear ? t("memory.trash.clearAgain") : t("memory.trash.clear")),
            ) : null,
          ),
        );
      }

      const trigger = h("button", {
        ref: triggerRef,
        type: "button",
        className: "dsh-memory-trigger",
        onClick: () => setOpen(true),
        "aria-haspopup": "dialog",
        "aria-expanded": open ? "true" : "false",
        title: t("dock.tooltip"),
      },
        h(RecallIcon),
        h("span", null, t("dock.label")),
      );

      const searchForm = h("form", {
        className: "dsh-memory-search",
        onSubmit: (event) => {
          event.preventDefault();
          if (tab === "memory") void loadMemories(memoryQuery);
          else void runSearch();
        },
      },
        h("input", {
          ref: inputRef,
          className: "dsh-memory-input",
          type: "text",
          value: tab === "memory" ? memoryQuery : query,
          onChange: (event) => {
            if (tab === "memory") { setMemoryQuery(event.target.value); if (memoryError) setMemoryError(null); }
            else { setQuery(event.target.value); if (error) setError(null); }
          },
          placeholder: tab === "memory" ? t("memory.searchPlaceholder") : t("search.placeholder"),
          "aria-label": tab === "memory" ? t("memory.searchLabel") : t("search.label"),
          autoComplete: "off",
          spellCheck: false,
          maxLength: 200,
        }),
        h("button", {
          type: "submit",
          className: "dsh-memory-search-btn",
          disabled: tab === "memory" ? memoryLoading : searching || query.trim() === "",
        }, tab === "memory" ? (memoryLoading ? t("search.searching") : t("search.button")) : (searching ? t("search.searching") : t("search.button"))),
      );

      const unifiedForm = h("form", {
        className: "dsh-memory-search",
        onSubmit: (event) => {
          event.preventDefault();
          void runUnifiedSearch();
        },
      },
        h("input", {
          ref: inputRef,
          className: "dsh-memory-input",
          type: "text",
          value: unifiedQuery,
          onChange: (event) => { setUnifiedQuery(event.target.value); if (unifiedError) setUnifiedError(null); },
          placeholder: t("unified.placeholder"),
          "aria-label": t("unified.label"),
          autoComplete: "off",
          spellCheck: false,
          maxLength: 200,
        }),
        h("button", {
          type: "submit",
          className: "dsh-memory-search-btn",
          disabled: unifiedSearching || unifiedQuery.trim() === "",
        }, unifiedSearching ? t("unified.searching") : t("search.button")),
      );

      const memoryForm = formOpen ? h("div", { className: "dsh-memory-memform" },
        h("p", { className: "dsh-memory-form-title" }, t(editingId ? "memory.form.titleEdit" : "memory.form.titleNew")),
        h("textarea", {
          className: "dsh-memory-textarea",
          value: formText,
          onChange: (event) => setFormText(event.target.value),
          placeholder: t("memory.form.textPlaceholder"),
          "aria-label": t("memory.form.textLabel"),
          maxLength: 2000,
          rows: 3,
        }),
        h("div", { className: "dsh-memory-form-row" },
          h("label", { className: "dsh-memory-check" },
            t("memory.form.kindLabel"),
            h("select", {
              className: "dsh-memory-select",
              value: formKind,
              onChange: (event) => setFormKind(event.target.value),
              "aria-label": t("memory.form.kindLabel"),
            }, ["fact", "preference", "relation", "event", "promise", "note"].map((kind) => h("option", { key: kind, value: kind }, kindText(kind)))),
          ),
          h("input", {
            className: "dsh-memory-form-input",
            type: "text",
            value: formScope,
            onChange: (event) => setFormScope(event.target.value),
            placeholder: t("memory.form.scopePlaceholder"),
            "aria-label": t("memory.form.scopeLabel"),
            autoComplete: "off",
            spellCheck: false,
            maxLength: 100,
          }),
        ),
        h("label", { className: "dsh-memory-check" },
          h("input", { type: "checkbox", checked: formPinned, onChange: (event) => setFormPinned(event.target.checked) }),
          t("memory.form.pinnedLabel"),
        ),
        h("div", { className: "dsh-memory-actions" },
          h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => void saveMemoryForm() }, t("memory.save")),
          h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: cancelMemoryForm }, t("memory.cancel")),
        ),
      ) : null;

      let memoryScopePanel = null;
      if (currentSessionId !== "" || excludedSessionRows.length > 0 || petMemoryAvailable) {
        memoryScopePanel = h("section", { className: "dsh-memory-scope", "aria-label": t("memory.scope.title") },
          h("p", { className: "dsh-memory-form-title" }, t("memory.scope.title")),
          currentSessionId !== "" ? h(React.Fragment, null,
            h("div", { className: "dsh-memory-scope-row" },
              h("span", { className: "dsh-memory-scope-text" }, t("memory.scope.current", { title: currentSessionLabel })),
              h("span", { className: "dsh-memory-chip" }, currentSessionExcluded ? t("memory.scope.excluded") : t("memory.scope.included")),
              h("button", {
                type: "button",
                className: "dsh-memory-small-btn",
                disabled: memoryBusy,
                onClick: () => void setScopeExclusion("session", currentSessionId, !currentSessionExcluded),
              }, currentSessionExcluded ? t("memory.includeSession") : t("memory.excludeSession")),
            ),
            h("p", { className: "dsh-memory-scope-note" }, t("memory.scope.hint")),
          ) : null,
          excludedSessionRows.length > 0 ? h("details", { className: "dsh-memory-excluded" },
            h("summary", null, t("memory.excludedSessions", { count: excludedSessionRows.length })),
            excludedSessionRows.map((item) => h("div", { key: item.id, className: "dsh-memory-excluded-row" },
              h("span", { className: "dsh-memory-scope-text" }, item.title),
              h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => void setScopeExclusion("session", item.id, false) }, t("memory.includeSession")),
            )),
          ) : null,
          petMemoryAvailable ? h("div", { className: "dsh-memory-pets" },
            h("p", { className: "dsh-memory-section-title" }, t("memory.scope.petsTitle")),
            h("div", { className: "dsh-memory-scope-row" },
              h("span", { className: "dsh-memory-scope-text" }, t("memory.scope.petGlobal")),
              h("span", { className: "dsh-memory-chip" }, petGlobalStatus),
              h("button", {
                type: "button",
                className: "dsh-memory-small-btn",
                disabled: memoryBusy,
                onClick: () => void setScopeExclusion("pet", "*", !allPetsPaused),
              }, allPetsPaused ? t("memory.resumeAllPets") : t("memory.pauseAllPets")),
            ),
            !allPetsPaused && knownPetIds.length > 0 ? knownPetIds.map((petId) => {
              const petExcluded = exclusionPets.includes(petId);
              return h("div", { key: petId, className: "dsh-memory-scope-row" },
                h("span", { className: "dsh-memory-scope-text" }, t("memory.scope.pet", { pet: petId })),
                h("span", { className: "dsh-memory-chip" }, petExcluded ? t("memory.scope.excluded") : t("memory.scope.included")),
                h("button", {
                  type: "button",
                  className: "dsh-memory-small-btn",
                  disabled: memoryBusy,
                  onClick: () => void setScopeExclusion("pet", petId, !petExcluded),
                }, petExcluded ? t("memory.resumePet") : t("memory.pausePet")),
              );
            }) : null,
            h("p", { className: "dsh-memory-scope-note" }, t("memory.scope.petHint")),
          ) : null,
        );
      }

      let healthPanel = null;
      if (memoryHealth) {
        const hs = memoryHealth.stats || {};
        const store = memoryHealth.store || {};
        const snapshots = memoryHealth.snapshots || {};
        const providers = memoryHealth.providers || {};
        const bytes = Number(store.bytes) || 0;
        const size = bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : bytes >= 1024 ? Math.round(bytes / 1024) + " KB" : bytes + " B";
        const providerNames = (providers.list || []).map((provider) => provider.id).join(", ");
        healthPanel = h("details", { className: "dsh-memory-trash", onToggle: (event) => { if (event.currentTarget.open) void refreshHealth(); } },
          h("summary", null, t("memory.health.title")),
          h("div", { className: "dsh-memory-actions" },
            h("button", { type: "button", className: "dsh-memory-small-btn", disabled: healthLoading, onClick: () => void refreshHealth() }, healthLoading ? t("memory.health.loading") : t("memory.health.refresh")),
          ),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.health.store", { path: store.path || "", size })),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.health.counts", { active: hs.active || 0, candidate: hs.candidate || 0, archived: hs.archived || 0, episodes: hs.episodes || 0, trash: hs.trash || 0, expired: hs.trashExpired || 0 })),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.health.snapshots", { count: snapshots.count || 0 })),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.health.providers", { builtin: providers.builtin || 0, external: providers.external || 0, names: providerNames })),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.health.feedback", { helpful: hs.feedbackHelpful || 0, notHelpful: hs.feedbackNotHelpful || 0 })),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.health.sourceFeedback", { helpful: hs.sourceFeedbackHelpful || 0, notHelpful: hs.sourceFeedbackNotHelpful || 0 })),
        );
      }

      const petProfileList = Array.isArray(petProfiles) ? petProfiles : [];
      const selectedPetId = petProfileList.some((profile) => profile.id === petAffectPetId) ? petAffectPetId : ((petProfileList[0] && petProfileList[0].id) || "");
      const selectedMemoryId = allMemories.some((entry) => entry.id === petAffectMemoryId) ? petAffectMemoryId : ((allMemories[0] && allMemories[0].id) || "");
      const affectOwnerChoices = Array.from(new Set([...petProfileList.map((profile) => profile.owner), ...affectRecords.map((record) => record.owner)])).sort();
      const effectiveAffectOwner = affectOwnerFilter !== "all" && affectOwnerChoices.includes(affectOwnerFilter) ? affectOwnerFilter : "all";
      const visibleAffectRecords = effectiveAffectOwner === "all" ? affectRecords : affectRecords.filter((record) => record.owner === effectiveAffectOwner);
      const petProfilePanel = petProfileList.length > 0 ? h("details", { className: "dsh-memory-trash" },
        h("summary", null, t("affect.petProfiles.title", { count: petProfileList.length })),
        h("p", { className: "dsh-memory-scope-note" }, t("affect.petProfiles.hint")),
        petAffectStatus ? h("p", { className: "dsh-memory-scope-note" }, petAffectStatus.enabled ? t("affect.petStatus.enabled", { limit: petAffectStatus.affectLimit, chars: petAffectStatus.maxAffectChars }) : t("affect.petStatus.disabled")) : null,
        petProfileList.map((profile) => {
          const personaMarkCount = affectRecords.filter((record) => record.owner === profile.owner && record.targetType === "persona").length;
          return h("div", { key: "pet-profile-" + profile.id, className: "dsh-memory-card" },
            h("div", { className: "dsh-memory-card-head" },
              h("span", { className: "dsh-memory-chip" }, profile.name),
              h("span", { className: "dsh-memory-result-when" }, profile.owner),
              h("span", { className: "dsh-memory-result-when" }, t("affect.petProfiles.source." + profile.personaSource)),
            ),
            profile.persona
              ? h("p", { className: "dsh-memory-card-text", style: { whiteSpace: "pre-wrap" } }, profile.persona)
              : h("p", { className: "dsh-memory-scope-note" }, t("affect.petProfiles.noPersona")),
            personaMarkCount > 0 ? h("p", { className: "dsh-memory-scope-note" }, t("affect.petProfiles.personaMarks", { count: personaMarkCount })) : null,
          );
        }),
      ) : null;
      const petAffectForm = petAffectOpen && petProfileList.length > 0 ? h("div", { className: "dsh-memory-memform" },
        h("p", { className: "dsh-memory-form-title" }, t("affect.pet.formTitle")),
        h("p", { className: "dsh-memory-scope-note" }, t("affect.pet.formHint")),
        h("label", { className: "dsh-memory-check" }, t("affect.pet.petLabel"),
          h("select", {
            className: "dsh-memory-select",
            value: selectedPetId,
            onChange: (event) => { setPetAffectPetId(event.target.value); setPetPreview(null); },
            "aria-label": t("affect.pet.petLabel"),
          }, petProfileList.map((profile) => h("option", { key: profile.id, value: profile.id }, profile.name + " · " + profile.owner))),
        ),
        h("label", { className: "dsh-memory-check" }, t("affect.pet.targetTypeLabel"),
          h("select", {
            className: "dsh-memory-select",
            value: petAffectTargetType,
            onChange: (event) => setPetAffectTargetType(event.target.value),
            "aria-label": t("affect.pet.targetTypeLabel"),
          }, ["memory", "persona"].map((type) => h("option", { key: type, value: type }, t("affect.targetType." + type)))),
        ),
        petAffectTargetType === "memory"
          ? h("label", { className: "dsh-memory-check" }, t("affect.pet.memoryLabel"),
              allMemories.length > 0
                ? h("select", {
                    className: "dsh-memory-select",
                    value: selectedMemoryId,
                    onChange: (event) => setPetAffectMemoryId(event.target.value),
                    "aria-label": t("affect.pet.memoryLabel"),
                  }, allMemories.map((entry) => h("option", { key: entry.id, value: entry.id }, shortenText(entry.text, 90))))
                : h("span", { className: "dsh-memory-scope-note" }, t("affect.pet.noMemories")),
            )
          : h("p", { className: "dsh-memory-scope-note" }, t("affect.pet.personaTargetHint")),
        h("div", { className: "dsh-memory-form-row" },
          h("label", { className: "dsh-memory-check" }, t("affect.pet.salienceLabel"),
            h("select", {
              className: "dsh-memory-select",
              value: String(petAffectSalience),
              onChange: (event) => setPetAffectSalience(Number(event.target.value)),
              "aria-label": t("affect.pet.salienceLabel"),
            }, [1, 2, 3, 4, 5].map((value) => h("option", { key: value, value: String(value) }, String(value)))),
          ),
          h("input", {
            className: "dsh-memory-form-input",
            type: "text",
            value: petAffectTags,
            onChange: (event) => setPetAffectTags(event.target.value),
            placeholder: t("affect.pet.tagsPlaceholder"),
            "aria-label": t("affect.pet.tagsLabel"),
            autoComplete: "off",
            spellCheck: false,
            maxLength: 200,
          }),
        ),
        h("textarea", {
          className: "dsh-memory-textarea",
          value: petAffectNote,
          onChange: (event) => setPetAffectNote(event.target.value),
          placeholder: t("affect.pet.notePlaceholder"),
          "aria-label": t("affect.pet.noteLabel"),
          maxLength: 500,
          rows: 2,
        }),
        h("div", { className: "dsh-memory-actions" },
          h("button", { type: "button", className: "dsh-memory-small-btn", disabled: affectBusy || memoryBusy || (petAffectTargetType === "memory" && allMemories.length === 0), onClick: () => void savePetAffect() }, t("affect.pet.save")),
          h("button", { type: "button", className: "dsh-memory-small-btn", disabled: affectBusy || memoryBusy, onClick: () => setPetAffectOpen(false) }, t("memory.cancel")),
        ),
      ) : null;

      const petPreviewPanel = petProfileList.length > 0 ? h("details", { className: "dsh-memory-trash" },
        h("summary", null, t("affect.preview.title")),
        h("p", { className: "dsh-memory-scope-note" }, t("affect.preview.hint")),
        h("div", { className: "dsh-memory-form-row" },
          h("input", {
            className: "dsh-memory-form-input",
            type: "text",
            value: petPreviewQuery,
            onChange: (event) => setPetPreviewQuery(event.target.value),
            placeholder: t("affect.preview.placeholder"),
            "aria-label": t("affect.preview.queryLabel"),
            autoComplete: "off",
            spellCheck: false,
            maxLength: 500,
          }),
          h("button", { type: "button", className: "dsh-memory-small-btn", disabled: petPreviewBusy || !selectedPetId, onClick: () => void loadPetPreview() }, petPreviewBusy ? t("affect.preview.loading") : t("affect.preview.button")),
        ),
        petPreviewError ? h("p", { className: "dsh-memory-status is-error", role: "status" }, petPreviewError) : null,
        petPreview ? h("div", null,
          h("p", { className: "dsh-memory-scope-note" }, petPreview.paused ? t("affect.preview.paused") : petPreview.enabled ? t("affect.preview.enabled") : t("affect.preview.disabled")),
          h("pre", { className: "dsh-memory-card-text", style: { whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: "280px", overflow: "auto" } }, petPreview.hasContent ? petPreview.text : t("affect.preview.empty")),
        ) : null,
      ) : null;
      const affectHistoryPanel = affectHistory.length > 0 ? h("details", { className: "dsh-memory-trash" },
        h("summary", null, t("affect.history.title", { count: affectHistory.length })),
        h("p", { className: "dsh-memory-scope-note" }, t("affect.history.hint")),
        h("div", { className: "dsh-memory-actions" },
          h("button", { type: "button", className: "dsh-memory-small-btn", disabled: affectBusy || memoryBusy, onClick: () => void clearAffectHistory() }, t(confirmClearAffectHistory ? "affect.history.confirmClear" : "affect.history.clear")),
        ),
        h("ul", { className: "dsh-memory-results" }, affectHistory.slice().reverse().map((event) => {
          const sourceKey = event.source;
          const sourceText = ["agent", "host", "manual", "unknown", "cascade", "import"].includes(sourceKey) ? t("affect.source." + sourceKey) : sourceKey;
          const pieces = [t("affect.history." + event.action)];
          if (event.owner) pieces.push(event.owner);
          if (event.targetType) pieces.push(t("affect.targetType." + event.targetType) + (event.targetId ? " " + shortenText(event.targetId, 24) : ""));
          if (Number.isInteger(event.revision)) pieces.push("v" + event.revision);
          if (Number.isFinite(event.removed)) pieces.push(t("affect.history.removed", { count: event.removed }));
          if (Number.isFinite(event.count)) pieces.push(t("affect.history.count", { count: event.count }));
          if (event.mode) pieces.push(t("affect.history.mode." + event.mode));
          pieces.push(t("affect.history.source", { source: sourceText }));
          return h("li", { key: event.id, className: "dsh-memory-card" },
            h("p", { className: "dsh-memory-scope-note" }, formatWhen(event.at)),
            h("p", { className: "dsh-memory-card-text" }, pieces.join(" · ")),
          );
        })),
      ) : null;

      let affectPanel = null;
      if (affectRecords.length > 0 || affectSummary !== null || affectLoading || affectError) {
        const activeAffectCount = affectSummary && Number.isFinite(affectSummary.active) ? affectSummary.active : affectRecords.length;
        affectPanel = h("div", { className: "dsh-memory-stack" },
          h("h3", { className: "dsh-memory-section-title" }, t("affect.title", { count: activeAffectCount })),
          affectNotice ? h("p", { className: "dsh-memory-notice", role: "status" }, affectNotice) : null,
          affectError ? h("p", { className: "dsh-memory-status is-error", role: "status" }, affectError) : null,
          affectLoading && affectRecords.length === 0 ? h("p", { className: "dsh-memory-status", role: "status" }, t("affect.loading")) : null,
          affectOwnerChoices.length > 1 ? h("label", { className: "dsh-memory-check" }, t("affect.filter.owner"),
            h("select", {
              className: "dsh-memory-select",
              value: effectiveAffectOwner,
              onChange: (event) => setAffectOwnerFilter(event.target.value),
              "aria-label": t("affect.filter.owner"),
            }, [
              h("option", { key: "all", value: "all" }, t("affect.filter.all")),
              ...affectOwnerChoices.map((owner) => {
                const profile = petProfileList.find((item) => item.owner === owner);
                return h("option", { key: owner, value: owner }, profile ? profile.name + " · " + owner : owner);
              }),
            ]),
          ) : null,
          petProfilePanel,
          petProfileList.length > 0 ? h("div", { className: "dsh-memory-actions" },
            h("button", { type: "button", className: "dsh-memory-small-btn", disabled: affectBusy || memoryBusy, onClick: () => setPetAffectOpen((open) => !open) }, t(petAffectOpen ? "affect.pet.close" : "affect.pet.open")),
          ) : null,
          petAffectForm,
          petPreviewPanel,
          visibleAffectRecords.length === 0 ? h("p", { className: "dsh-memory-status", role: "status" }, t(affectRecords.length === 0 ? "affect.empty" : "affect.emptyFiltered")) : h("ul", { className: "dsh-memory-results" }, visibleAffectRecords.map((record) => {
            const sourceKey = record.updatedBy || record.createdBy;
            const sourceText = sourceKey ? (["agent", "host", "manual", "unknown", "cascade", "import"].includes(sourceKey) ? t("affect.source." + sourceKey) : sourceKey) : "";
            const targetMemory = record.targetType === "memory" ? allMemories.find((entry) => entry.id === record.targetId) : null;
            const targetTypeText = t("affect.targetType." + record.targetType);
            const targetText = record.targetType === "memory"
              ? t("affect.target.memory", { text: targetMemory ? shortenText(targetMemory.text, 160) : (record.targetId || "") })
              : (record.targetId ? t("affect.target", { type: targetTypeText, id: record.targetId }) : targetTypeText);
            const canEditPetAffect = typeof record.owner === "string" && record.owner.startsWith("pet:") && !record.sessionId && petProfileList.some((profile) => profile.owner === record.owner) && (record.targetType === "persona" || (record.targetType === "memory" && allMemories.some((entry) => entry.id === record.targetId)));
            return h("li", { key: record.id, className: "dsh-memory-card" },
              h("div", { className: "dsh-memory-card-head" },
                h("span", { className: "dsh-memory-chip" }, (() => { const profile = petProfileList.find((item) => item.owner === record.owner); return profile ? profile.name + " · " + record.owner : record.owner; })()),
                h("span", { className: "dsh-memory-chip" }, t("affect.salience", { value: record.salience })),
                record.sessionId ? h("span", { className: "dsh-memory-result-when" }, record.sessionId) : null,
                sourceText ? h("span", { className: "dsh-memory-result-when" }, t("affect.sourceBadge", { source: sourceText, revision: Number.isInteger(record.revision) ? record.revision : 1 })) : null,
              ),
              h("p", { className: "dsh-memory-source" }, targetText),
              Array.isArray(record.tags) && record.tags.length > 0 ? h("div", { className: "dsh-memory-actions" }, record.tags.map((tag, index) => h("span", { key: "affect-tag-" + index, className: "dsh-memory-chip" }, tag))) : null,
              record.note ? h("p", { className: "dsh-memory-card-text" }, record.note) : null,
              Number.isFinite(record.expiresAt) ? h("p", { className: "dsh-memory-scope-note" }, t("affect.expires", { when: formatWhen(record.expiresAt) })) : null,
              h("div", { className: "dsh-memory-actions" },
                canEditPetAffect ? h("button", { type: "button", className: "dsh-memory-small-btn", disabled: affectBusy || memoryBusy, onClick: () => editPetAffectRecord(record) }, t("affect.edit")) : null,
                h("button", { type: "button", className: "dsh-memory-small-btn", disabled: affectBusy || memoryBusy, onClick: () => void forgetAffectRecord(record.id) }, t("affect.remove")),
              ),
            );
          })),
          affectRecords.length > 0 || (affectSummary && affectSummary.expired > 0) ? h("div", { className: "dsh-memory-actions" },
            affectSummary && affectSummary.expired > 0 ? h("button", { type: "button", className: "dsh-memory-small-btn", disabled: affectBusy || memoryBusy, onClick: () => void pruneExpiredAffect() }, t("affect.pruneExpired", { count: affectSummary.expired })) : null,
            affectRecords.length > 0 ? h("button", { type: "button", className: "dsh-memory-small-btn", disabled: affectBusy || memoryBusy, onClick: () => void clearAffectPartition() },
              confirmClearAffect ? t("affect.confirmClear") : t("affect.clear")) : null,
          ) : null,
          affectHistoryPanel,
        );
      }

      let conflictsPanel = null;
      if (memoryEntries !== null) {
        const conflictEntriesText = (proposal) => proposal.entryIds.map((id) => {
          const found = allMemories.find((entry) => entry.id === id);
          return found ? shortenText(found.text, 80) : id;
        }).join(" ↔ ");
        conflictsPanel = h("details", { className: "dsh-memory-trash" },
          h("summary", null, t("memory.conflicts.title")),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.conflicts.hint")),
          h("div", { className: "dsh-memory-actions" },
            h("button", { type: "button", className: "dsh-memory-small-btn", disabled: conflictsBusy || memoryBusy, onClick: () => void findConflicts() },
              conflictsBusy ? t("memory.conflicts.checking") : t("memory.conflicts.check")),
          ),
          conflictsError ? h("p", { className: "dsh-memory-status is-error", role: "status" }, conflictsError) : null,
          conflicts === null ? null : conflicts.length === 0
            ? h("p", { className: "dsh-memory-status", role: "status" }, t("memory.conflicts.empty"))
            : h("ul", { className: "dsh-memory-results" }, conflicts.map((proposal) => h("li", { key: proposal.id, className: "dsh-memory-card" },
                h("div", { className: "dsh-memory-card-head" },
                  h("span", { className: "dsh-memory-chip" }, t("memory.conflicts.type." + proposal.type)),
                  h("span", { className: "dsh-memory-result-when" }, t("memory.conflicts.similarity", { value: proposal.similarity })),
                ),
                h("p", { className: "dsh-memory-source" }, t("memory.conflicts.between", { entries: conflictEntriesText(proposal) })),
                h("p", { className: "dsh-memory-card-text" }, proposal.suggestedText),
                h("p", { className: "dsh-memory-scope-note" }, t("memory.conflicts.confirmNote")),
                h("div", { className: "dsh-memory-actions" },
                  h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy || consolidatingId !== null, onClick: () => void createConsolidation(proposal) },
                    consolidatingId === proposal.id ? t("memory.conflicts.creating") : t("memory.conflicts.create")),
                ),
              ))),
        );
      }

      let workbenchPanel = null;
      if (workbench) {
        const wb = workbench;
        const candidateCount = wb.candidates && wb.candidates.count ? wb.candidates.count : 0;
        const conflictCount = wb.conflicts && wb.conflicts.count ? wb.conflicts.count : 0;
        const expiredCount = wb.expiredTrash && wb.expiredTrash.count ? wb.expiredTrash.count : 0;
        const staleCount = wb.stale && wb.stale.count ? wb.stale.count : 0;
        const pendingTotal = candidateCount + conflictCount + expiredCount + staleCount;
        workbenchPanel = h("details", { className: "dsh-memory-trash" },
          h("summary", null, t("memory.workbench.title", { count: pendingTotal })),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.workbench.hint")),
          pendingTotal === 0 ? h("p", { className: "dsh-memory-status", role: "status" }, t("memory.workbench.empty")) : null,
          h("p", { className: "dsh-memory-scope-note" }, t("memory.workbench.candidates", { count: candidateCount })),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.workbench.conflicts", { count: conflictCount })),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.workbench.expiredTrash", { count: expiredCount })),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.workbench.stale", { count: staleCount, days: wb.stale && wb.stale.archiveDays ? wb.stale.archiveDays : staleAfterDays })),
          h("div", { className: "dsh-memory-actions" },
            conflictCount > 0 ? h("button", { type: "button", className: "dsh-memory-small-btn", disabled: conflictsBusy || memoryBusy, onClick: () => void findConflicts() },
              conflictsBusy ? t("memory.conflicts.checking") : t("memory.workbench.showConflicts")) : null,
            expiredCount > 0 ? h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => void purgeExpiredTrash() }, t("memory.workbench.purgeExpired")) : null,
            staleCount > 0 ? h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => void archiveStaleMemories() }, t("memory.workbench.archiveStale")) : null,
            h("button", { type: "button", className: "dsh-memory-small-btn", disabled: workbenchBusy, onClick: () => void loadWorkbench() },
              workbenchBusy ? t("memory.workbench.refreshing") : t("memory.workbench.refresh")),
          ),
        );
      }

      const memoryPanel = h(React.Fragment, null,
        h("div", { className: "dsh-memory-toolbar" },
          h("p", { className: "dsh-memory-stats", role: "status", "aria-live": "polite" }, statsText),
          h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: openNewMemoryForm }, t("memory.add")),
        ),
        memoryNotice ? h("p", { className: "dsh-memory-notice", role: "status" }, memoryNotice) : null,
        workbenchPanel,
        memoryScopePanel,
        memoryForm,
        memoryBody,
        conflictsPanel,
        healthPanel,
        h("details", { className: "dsh-memory-trash" },
          h("summary", null, t("memory.backup.title")),
          h("p", { className: "dsh-memory-scope-note" }, t("memory.backup.note")),
          h("div", { className: "dsh-memory-actions" },
            h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => void exportMemories() }, t("memory.backup.export")),
            h("button", { type: "button", className: "dsh-memory-small-btn", disabled: memoryBusy, onClick: () => { if (fileInputRef.current) fileInputRef.current.click(); } }, t("memory.backup.import")),
          ),
          h("input", {
            ref: fileInputRef,
            type: "file",
            accept: ".json,application/json",
            style: { display: "none" },
            onChange: (event) => { void importMemories(event); },
          }),
        ),
        memoryIntegration ? h("p", { className: "dsh-memory-foot" },
          memoryIntegration.petProviderRegistered ? t("memory.integration.on") : t("memory.integration.off"),
          memoryIntegration.error ? " · " + t("memory.integration.error", { error: memoryIntegration.error }) : "",
        ) : null,
      );

      const dialog = open && typeof document !== "undefined" ? ReactDOM.createPortal(
        h("div", {
          className: "dsh-memory-overlay",
          ref: overlayRef,
          onMouseDown: (event) => { if (event.target === event.currentTarget) closeDialog(); },
        },
          h("section", {
            className: "dsh-memory-dialog",
            role: "dialog",
            "aria-modal": "true",
            "aria-labelledby": titleId,
            tabIndex: -1,
            ref: dialogRef,
          },
            h("div", { className: "dsh-memory-head" },
              h("div", null,
                h("h2", { id: titleId, className: "dsh-memory-title" }, t("panel.title")),
                h("p", { className: "dsh-memory-sub" }, t("panel.subtitle")),
              ),
              h("button", { type: "button", className: "dsh-memory-close", onClick: closeDialog, "aria-label": t("action.close"), title: t("action.close") }, "×"),
            ),
            h("div", { className: "dsh-memory-tabs", role: "tablist", "aria-label": t("tabs.label") },
              h("button", { type: "button", role: "tab", "aria-selected": tab === "memory" ? "true" : "false", className: "dsh-memory-tab" + (tab === "memory" ? " is-active" : ""), onClick: () => setTab("memory") }, t("tabs.memory")),
              h("button", { type: "button", role: "tab", "aria-selected": tab === "unified" ? "true" : "false", className: "dsh-memory-tab" + (tab === "unified" ? " is-active" : ""), onClick: () => setTab("unified") }, t("tabs.unified")),
              h("button", { type: "button", role: "tab", "aria-selected": tab === "affect" ? "true" : "false", className: "dsh-memory-tab" + (tab === "affect" ? " is-active" : ""), onClick: () => setTab("affect") }, t("tabs.affect")),
            ),
            tab === "affect" ? null : tab === "memory" ? searchForm : unifiedForm,
            h("p", { className: "dsh-memory-hint" }, t(tab === "memory" ? "memory.hint" : tab === "affect" ? "affect.hint" : "unified.hint")),
            tab === "memory" ? memoryPanel : tab === "affect" ? affectPanel : unifiedBody,
            h("span", { className: "dsh-memory-sr-only", role: "status", "aria-live": "polite" }, tab === "unified" ? (unifiedSearching ? t("unified.searching") : unifiedResults !== null ? t("unified.found", { count: unifiedResults.length }) : "") : ""),
          ),
        ),
        document.body,
      ) : null;

      return h(React.Fragment, null,
        h("style", { dangerouslySetInnerHTML: { __html: STYLES } }),
        trigger,
        dialog,
      );
    }

    return {
      inject: ["slots", "locale"],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICT), "memory-book: dictionaries");
        const BoundMemoryDock = (props) => h(MemoryDock, Object.assign({ host: ctx }, props));
        ctx.slots.inject("conversation.composer.dock", () => ctx.slots.register({
          name: "conversation.composer.dock",
          id: "memory-book",
          order: 30,
          locale: NS,
        }, BoundMemoryDock));
      },
    };
  },
});
