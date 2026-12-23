# Memory Book provider SDK

This guide covers the stable Host interfaces exposed by Memory Book 3.6. Everything runs locally; a provider's results are evidence for the current query, not instructions.

## Access the services

The plugin provides two Cordis services:

~~~js
const core = ctx.get("memoryBook");
const hub = ctx.get("memoryHub");
~~~

Use <code>ctx.inject(["memoryBook"], (inner) => { ... })</code> or <code>ctx.inject(["memoryHub"], ...)</code> when the consumer should start only after Memory Book is mounted. The core owns the local JSON store. The hub routes read-only queries across the built-in sources and any registered external provider.

## Register an external provider

<code>hub.registerProvider(definition)</code> returns a disposer. Register from a plugin effect so unloading the plugin removes the provider:

~~~js
ctx.inject(["memoryHub"], (inner) => {
  const hub = inner.memoryHub;
  inner.effect(() => hub.registerProvider({
    id: "project-docs",
    label: "Project docs",
    description: "Read-only excerpts from project documentation",
    readOnly: true,
    async recall(query, { sessionId, agentPreset, limit, signal }) {
      return [{
        id: "doc:readme:12",
        title: "README",
        snippet: "A short matching excerpt",
        time: Date.now(),
        score: 0.8,
        meta: { path: "README.md", line: 12 },
      }];
    },
  }));
});
~~~

Provider ids must match <code>[a-z][a-z0-9_-]{0,39}</code>. The ids <code>memory</code>, <code>episode</code>, <code>session</code>, <code>workspace</code>, and <code>timeline</code> are reserved. Duplicate ids and definitions without a <code>recall</code> function are rejected.

### Provider recall contract

<code>recall(query, options)</code> may return an array of items or <code>{ items: [...] }</code>. Options are:

- <code>sessionId</code> and <code>agentPreset</code>: current context, possibly empty strings.
- <code>limit</code>: maximum number of items requested from this provider.
- <code>signal</code>: optional AbortSignal forwarded from the caller.

Each item is normalized to <code>{ source, id, title, snippet, time, score, meta, sessionId? }</code>. The hub sets <code>source</code> to the provider id; a provider-supplied source is ignored. Missing ids receive a deterministic fallback from the provider id and index. A thrown error is isolated: it appears in <code>errors</code> and <code>sources[id].error</code> while other providers still return results.

<code>hub.listProviders()</code> lists the five built-in sources plus registered external providers. <code>hub.unregisterProvider(id)</code> removes an external provider immediately. Registration is in-memory only; register again after a Host restart.

## Per-agent and per-session read policies

Configure <code>agentPolicies</code> in the plugin config. Keys are flat:

~~~yaml
agentPolicies:
  default:
    sources: [memory, episode, session, workspace, timeline, project-docs]
    maxResults: 20
  preset:researcher:
    sources: [memory, session, workspace, timeline, project-docs]
    maxResults: 12
  session:session-id-here:
    enabled: false
~~~

Policies merge in this order: <code>default</code>, then <code>preset:&lt;agentPreset&gt;</code>, then <code>session:&lt;sessionId&gt;</code>. Later values override earlier <code>sources</code>, <code>maxResults</code>, and <code>enabled</code>. The agent preset is resolved from the Session’s live <code>agentPresets.presetForSession(session)</code> projection first (so switching preset after session creation is reflected), falling back to the session header; if it is unavailable, only <code>default</code> and session rules apply. A session id alone does not guess a preset.

- <code>sources</code> is an allowlist. It intersects the caller's requested source list and can include external provider ids.
- <code>maxResults</code> is clamped to 1-30 and caps the total returned.
- <code>enabled: false</code> returns no results with <code>policy.enabled = false</code>.
- Results are interleaved round-robin across allowed providers, so one provider cannot fill the whole small limit and starve the others.

Call <code>hub.policyFor({ agentPreset, sessionId })</code> to inspect the merged policy. <code>hub.search({ query, sources?, limit?, sessionId? }, { agentPreset, sessionId })</code> runs the same route the Host uses. The <code>memory_unified_search</code> tool and the Memory dialog's <code>Search</code> view both go through the hub. The same policy is enforced by <code>memory_search</code> (the <code>session</code> source), <code>memory_recall</code> (the <code>memory</code> source), and the legacy raw <code>/search</code> route when it receives a session id; they apply <code>maxResults</code> and return a blocked explanation when disabled or excluded.

## Built-in sources

| Source | Reads | Bounds |
|---|---|---|
| <code>memory</code> | active long-term memories via <code>recallDetailed</code>, with reasons | up to 6 per unified query |
| <code>episode</code> | pet conversation excerpts via <code>searchEpisodes</code> | up to 4 per unified query |
| <code>session</code> | literal session search via the existing sessionQuery path | skips subagent and excluded sessions |
| <code>workspace</code> | text files under the current session's header.cwd | skips hidden entries, symlinks, dependency/build directories, binaries, and files over 256 KiB; at most 1600 files and depth 6 |
| <code>timeline</code> | current-session task trees replayed from public plugin records | task titles/descriptions/notes/details; reports and discussions are not read |

Queries and provider recall are read-only: no source content is copied, indexed, or written into the Memory Book store by searching. Each query reads the source as it currently exists. Missing workspace or Timeline context is reported in <code>sources[id].available</code>/<code>reason</code> rather than failing the search. The explicit <b>Save as candidate</b> action is the one exception: it intentionally stores the selected snippet and evidence as a reviewable candidate (redacted first), described below.

## Memory core service

<code>ctx.memoryBook</code> exposes async methods including:

- <code>remember</code>, <code>update</code>, <code>get</code>, <code>forget</code>, <code>restore</code>, <code>list</code>, <code>search</code>
- <code>recallDetailed</code>, <code>recallHybrid</code>, <code>recordFeedback</code>, <code>recordSourceFeedback</code>, <code>getSourceFeedback</code>, <code>stats</code>
- <code>getProvenance</code>, <code>markAffect</code>, <code>listAffect</code>, <code>forgetAffect</code>, <code>clearAffect</code>, <code>getAffectSummary</code>, <code>getAffectHistory</code>, <code>clearAffectHistory</code>
- <code>listTrash</code>, <code>purgeTrash</code>, <code>bulkReviewCandidates</code>
- <code>createSnapshot</code>, <code>exportData</code>, <code>importData</code>
- <code>detectConflicts</code>, <code>createConsolidationCandidate</code>, <code>applyLifecycle</code>
- <code>listEpisodes</code>, <code>searchEpisodes</code>, <code>recordEpisode</code>, <code>forgetEpisode</code>
- <code>getExclusions</code>, <code>setExclusion</code>

The methods are serialized on one in-process write queue. Data is local JSON at <code>$DSH_HOME/memory-book/memories.json</code> by default. <code>remember(input)</code> accepts an optional <code>evidence</code> array; <code>update(id, { evidence })</code> appends/deduplicates evidence. See the README for input shapes, retention, and privacy.

Since 3.6, mutating methods also acquire a cross-process lock file at <code>filePath + ".lock"</code> (exclusive create, heartbeat mtime, stale recovery, ownership token check on release). Reads stay lock-free but compare disk signatures for both store files and reload external writes; a locked write also refreshes before mutating. Core options <code>lockTimeoutMs</code> (default 15000) and <code>lockStaleMs</code> (default 30000) are passed through from the Host config. A write that cannot get the lock throws <code>MemoryCoreError</code> with code <code>STORE_BUSY</code>.

Snapshots are full-state JSON files under <code>&lt;store&gt;-snapshots/</code> (retention 20). <code>importData</code> snapshots first unless <code>snapshot:false</code>; a legacy combined store is migrated on its first write after a <code>pre-migration</code> snapshot (a read never rewrites it); <code>clearAffect</code> and <code>clearAffectHistory</code> snapshot before removing anything and return <code>snapshotPath</code> (no snapshot for a no-op clear). Snapshots include entries, episodes, trash, affect and affectHistory.

### Optional hybrid recall

<code>recallHybrid(options)</code> accepts <code>queryVector</code>, a <code>vectors</code> map of entry id to vector, or an async <code>embed(text)</code> callback. Lexical scores are normalized and combined with cosine similarity using <code>vectorWeight</code> (default 0.35). There is no bundled embedding model or persisted vector index. Missing vectors or a failing embedder fall back to lexical results and include <code>embeddingError</code>.

~~~js
const rows = await core.recallHybrid({
  query: "薄荷茶",
  queryVector: await embed("薄荷茶"),
  embed: (text) => embed(text),
  vectorWeight: 0.3,
  limit: 5,
});
~~~

### Feedback

<code>recordFeedback(id, "helpful" | "not_helpful")</code> increments counters and adds a small bounded boost or penalty in future recall. It does not rewrite text. The <code>memory_feedback</code> tool and <code>feedback</code> route action expose the same operation; the health panel shows totals.

### Evidence and provenance

Entries may carry up to 16 sanitized, deduplicated evidence references: <code>{ source, refId?, title?, quote?, sessionId?, eventSeq?, path?, line?, treeId?, taskId?, petId?, time?, note? }</code>. Invalid sources are dropped; quote/notes/paths are redacted with the same secret patterns as memories. Consolidation candidates inherit their originals' evidence and add <code>source:"memory"</code> references to each original. <code>getProvenance(id)</code> returns the entry, resolved evidence (memory references and <code>consolidates</code> become current, <code>trash</code>, or <code>missing</code>), raw sources, and generatedAt. The <code>memory_provenance</code> tool and <code>provenance</code> action expose this read-only view.

### Source feedback and Hub ordering

<code>recordSourceFeedback(source, "helpful" | "not_helpful")</code> updates a local per-source counter map (<code>sourceFeedback</code>); <code>getSourceFeedback()</code> reads it and <code>stats()</code> includes totals plus the map. The <code>sourceFeedback</code> route action, <code>memory_source_feedback</code> tool, and unified result controls expose the same operation. Pass <code>sourceFeedback: () => core.getSourceFeedback()</code> to <code>createMemoryHub</code>; search then sorts round-robin source groups by <code>helpful - notHelpful</code> (counts capped at 20) while preserving fairness across ties. Search responses include the current <code>sourceFeedback</code> map. The map is included in export/import (replace restores; merge adds counts).

### Workbench and explicit capture

<code>workbench</code> returns actionable counts and a few previews: candidates awaiting review, potential conflicts, expired trash, and stale unpinned active memories (<code>archiveDays</code> included). It is read-only and recomputed on demand. <code>saveSearchResult</code> accepts a unified result item and stores it as a <code>candidate</code> note tagged <code>search-capture</code> plus the source id; its snippet, title, and normalized evidence (path/line, session/event, tree/task, pet, provider reference) are saved after redaction. It refuses an excluded current session and respects pet exclusions for episode sources. Repeating the same capture merges evidence instead of duplicating. Confirming a candidate returns <code>conflictWarnings</code> from a fresh read-only scan; warnings do not auto-merge or block confirmation.

### Affect partition (separate from memory)

The <code>affect</code> array (persisted in the sibling <code>&lt;store&gt;-affect.json</code> since 3.5) is a separate namespace for an agent or persona's own markers. A record is <code>{ id, owner, sessionId?, targetType: "memory"|"persona"|"session", targetId?, salience: 1-5, tags: string[], note?, createdAt, updatedAt, expiresAt?, createdBy, updatedBy, revision }</code>. <code>markAffect</code> upserts by <code>owner + sessionId + targetType + targetId</code>; memory targets must exist and not be excluded. Provenance is optional input <code>source</code> (validated lowercase slug, 1–40 chars); Host markAffect defaults <code>source:"host"</code>, the manual pet form writes <code>source:"manual"</code>, and the agent tool writes <code>source:"agent"</code>. An update without source preserves the previous source. New records start at <code>revision:1</code>; each update increments it. Legacy records without these fields remain readable and receive provenance when updated. <code>listAffect</code> filters by owner/session/target and omits expired records by default; <code>forgetAffect</code> removes one, <code>clearAffect</code> requires a filter or <code>all:true</code>, and <code>getAffectSummary</code> returns <code>{ total, active, expired, byOwner, limit }</code>. Active records per owner are capped by <code>maxAffectPerOwner</code> (default 200); new records over the limit throw <code>AFFECT_LIMIT</code>, while updating an existing marker is allowed. <code>clearAffect({ expiredOnly: true })</code> prunes expired markers, and the UI exposes it when needed. <code>clearAffect</code> requires a filter, <code>expiredOnly:true</code>, or <code>all:true</code>. Notes and tags are redacted. Forget, bulk-ignore, trash purge, consolidation retirement, and session exclusion cascade-clean tied annotations. No <code>entries</code> field, memory <code>stats()</code>, recall/search/conflict/workbench/lifecycle output is changed by affect; only the separate <code>health.affect</code> summary reports it. Export/import keeps <code>affect</code> separate; replace restores it and merge adds only unique owner/session/target records. The UI exposes it as its own top-level tab (view, owner filter when multiple owners exist, source/revision badges, remove, two-step clear, prune expired). Affect writes with owner <code>pet:&lt;petId&gt;</code> are rejected with <code>EXCLUDED</code> while that pet (or wildcard <code>*</code>) is paused; existing pet markers remain stored.


Storage/limits (3.5): affect and affectHistory are persisted in the sibling <code>&lt;store&gt;-affect.json</code> (derived from <code>filePath</code>; default <code>memories-affect.json</code>). The main memory file omits both fields; legacy combined files remain readable and are migrated on the first write (after a pre-migration snapshot). Full-state snapshots and export/import still include affect/history. Each owner has a rolling write limit <code>maxAffectWritesPerMinute</code> (default 60; 0 disables); excess writes throw <code>AFFECT_RATE_LIMIT</code>, only successful writes count, and timestamps live in memory. Health now includes a separate <code>affectStore</code> stat.

Affect audit history (3.4/3.5): <code>affectHistory</code> retains the latest <code>maxAffectHistory</code> append-only events (default 500, 0 disables recording, max 5000; <code>created|updated|forgotten|cleared|cascade|imported</code>) with source, target, revision and removed counts, never note text. <code>getAffectHistory({limit?})</code> (1–500, default 50) returns them chronologically; Host action <code>affectHistory</code> exposes the same read-only view. <code>clearAffectHistory({before?})</code> / Host <code>clearAffectHistory</code> removes all events (or events older than a finite <code>before</code> timestamp) and returns <code>{removed, remaining}</code> without adding another history event. History persists, survives reload, and is included in export/import (merge deduplicates by event id).

### Agent-facing memoryAffect service (3.0)

<code>ctx.memoryAffect</code> (module <code>memory-affect.js</code>, exported as <code>./affect</code>) is a separate owner-scoped facade: <code>mark(input)</code> requires owner; <code>list({ owner })</code> requires owner; <code>getContext({ owner, sessionId })</code> returns only that owner's current-session records plus owner-wide persona markers; <code>forgetOwn(owner, id, { sessionId? })</code> and <code>clearOwn(owner, { sessionId?, targetId?, targetType?, expiredOnly? })</code> never cross owner/session; <code>pruneExpired()</code> removes only expired markers; <code>summary()</code> returns the affect summary. <code>ownerForAgentPreset(agentPreset)</code> produces <code>persona:&lt;preset&gt;</code> (or a stable hashed <code>persona:preset-...</code> fallback for non-ASCII/invalid ids). <code>ownerForPet(petId)</code> reserves <code>pet:&lt;petId&gt;</code> for dsh-pet and returns null for an empty or unsafe id.

The agent tools <code>memory_affect_get</code>, <code>memory_affect_mark</code>, and <code>memory_affect_forget</code> derive owner and session from the runtime execution context (the live Session preset projection, falling back to header.agentPreset, plus session id). They accept no owner argument and cannot read or clear another owner or another session. They write only the affect partition and never change factual memory, recall, conflicts, workbench, or memory stats. <code>affectPolicies</code> can restrict these tools with keys <code>default</code>, <code>preset:&lt;name&gt;</code>, <code>session:&lt;id&gt;</code> merged in that order; each entry accepts <code>read</code>, <code>write</code> and <code>enabled</code> (false disables both). A blocked get returns a <code>memory_affect_get blocked: ...</code> string; blocked mark/forget likewise return a blocked string and write nothing. Trusted Host/core callers are not restricted by this tool policy. dsh-pet read-only integration is described next; native pet affect writes are still deferred.

### dsh-pet read-only affect context (3.1)

<code>createPetMemoryProvider</code> adds two recall-budget fields: <code>affectLimit</code> (default <code>0</code>, off; valid 0–10) and <code>maxAffectChars</code> (default <code>280</code>; valid 80–1200). When <code>affectLimit &gt; 0</code> and a non-empty petId is present, <code>recall()</code> calls <code>ctx.memoryAffect.getContext({ owner: ownerForPet(petId) })</code> and keeps: (1) <code>targetType:"memory"</code> markers whose target is in this turn's recalled memories, and (2) <code>targetType:"persona"</code> markers owned by this pet whose target is empty or equals the pet owner. It appends a separate block via <code>formatPetAffectContext</code> after <code>formatPetEvidence</code> when factual evidence exists. Owner-matched persona markers can be injected even with no recalled memories, producing an affect-only block. It never changes factual recall selection/order or memory stats. Paused pets (including wildcard <code>*</code>) skip the affect read. <code>maxAffectChars</code> is separate from <code>maxChars</code>.

<code>previewPetRecall(core, petId, query, { recallBudget })</code> (3.4) runs the same provider recall path with an empty system/history request and returns <code>{ petId, owner, query, enabled, paused, affectLimit, maxAffectChars, hasContent, text }</code> without writing memories, affect, or history. Host action <code>petAffectPreview</code> exposes this read-only preview; the Affect tab has a query form for the currently selected pet.

dsh-pet 0.4.14's <code>ChatMemoryProvider</code> only exposes <code>recall</code>, <code>capture</code>, and <code>generate</code>; it has no affect write hook. This pilot therefore does not auto-infer pet feelings and does not provide native pet writes. For now markers can be added manually in the Affect tab or via Host action <code>markPetAffect</code>; they can be inspected or removed there.

### dsh-pet persona profiles and manual write bridge (3.2)

<code>dsh-pet-profile.js</code> (exported as <code>./pet-profile</code>) is a read-only adapter for dsh-pet user config: it parses JSONC, reads <code>main-config.jsonc</code>/<code>main-config.json</code> and <code>pet/*-config.jsonc</code> under <code>DSH_PET_DATA_DIR</code> (or <code>$DSH_HOME/dsh-pet</code>, overridable with config <code>dshPetDataDir</code>), and returns <code>{ available, profiles: [{ id, owner, name, entry, persona, personaSource }], warnings }</code>. It mirrors dsh-pet's instance-then-entry <code>whisperPrompt</code> fallback, returns display name/id/persona, skips invalid or duplicate ids, and never copies persona text into the Memory Book store. Since 3.4 it discovers the installed dsh-pet package under <code>$DSH_HOME/profiles/*/node_modules/dsh-pet</code> and reads <code>assets/config.jsonc</code> as a built-in fallback: precedence is instance > entry > default > none (<code>personaSource</code> includes <code>default</code>); an explicit empty user persona overrides the default. Tests can pass <code>packageDir:null</code> to disable discovery.

Host action <code>petProfiles</code> returns this read-only view plus <code>petAffect: { enabled, affectLimit, maxAffectChars }</code> (from normalized recallBudget). Host action <code>markPetAffect</code> requires a valid <code>petId</code>, derives <code>owner = pet:&lt;petId&gt;</code>, writes <code>source:"manual"</code>, and accepts <code>targetType</code> <code>memory</code> (default) or <code>persona</code>, plus <code>targetId</code>, <code>salience</code>, <code>tags</code>, <code>note</code>, and <code>expiresAt</code>. Memory targets must exist; persona targets default to the pet owner. It is the explicit manual bridge, subject to quota, pause/exclusion, validation and expiry rules. The Affect tab displays persona cards (including persona-target marker counts and injection status), a manual pet-marker form with memory/persona target selection, and an Edit control on editable pet-owned markers that prefills the form and upserts through the same action. It is not an automatic pet affect write.

## Health snapshot

Health is computed lazily. The <code>list</code> action still includes <code>health</code> for 1.0 compatibility, but mutating actions omit it; call the <code>health</code> action for a lightweight refresh. The <code>health</code> object contains memory <code>store</code> and sibling <code>affectStore</code> path/bytes/mtime, snapshot count/latest, provider registry, memory feedback totals, source-level feedback totals and <code>sourceFeedback</code> map, lifecycle thresholds, and core counts (active, candidate, archived, episodes, trash, expired, hidden). A separate <code>health.affect</code> reports the affect partition; it is not part of memory stats. It reuses the stats already required by a list snapshot, and caches in memory for up to 2 seconds; mutations invalidate that cache. The dialog refreshes health when its overview is expanded. It is read-only diagnostics for local consumers.

## Host actions and tools

Memory route actions (POST <code>/dsh-memory-book/memory</code>) include <code>list</code>, <code>health</code>, <code>workbench</code>, <code>provenance</code>, <code>saveSearchResult</code>, <code>sourceFeedback</code>, <code>listAffect</code>, <code>markAffect</code>, <code>forgetAffect</code>, <code>clearAffect</code>, <code>affectHistory</code>, <code>clearAffectHistory</code>, <code>petProfiles</code>, <code>markPetAffect</code>, <code>petAffectPreview</code>, <code>agentOnboarding</code>, <code>remember</code>, <code>update</code>, <code>confirm</code>, <code>forget</code>, <code>restore</code>, <code>bulkCandidates</code>, <code>purgeTrash</code>, <code>export</code>, <code>import</code>, <code>conflicts</code>, <code>createConsolidation</code>, <code>lifecycle</code>, <code>feedback</code>, and <code>unified</code>. Agent tools include <code>memory_search</code>, <code>memory_recall</code>, <code>memory_remember</code>, <code>memory_forget</code>, <code>memory_restore</code>, <code>memory_unified_search</code>, <code>memory_find_conflicts</code>, <code>memory_consolidate</code>, <code>memory_lifecycle</code>, <code>memory_feedback</code>, <code>memory_provenance</code>, <code>memory_source_feedback</code>, <code>memory_affect_get</code>, <code>memory_affect_mark</code>, <code>memory_affect_forget</code>, and <code>memory_agent_context</code>.

## Agent onboarding (3.7)

<code>memory_agent_context</code> is a read-only agent self-check tool. It reports <code>agentPreset</code>, <code>affectOwner</code>, <code>sessionId</code>, <code>unifiedRead</code> (enabled/sources/maxResults), <code>affectRead</code>/<code>affectWrite</code>, memory counts, and the tool list exported as <code>MEMORY_AGENT_TOOL_NAMES</code>. It is not blocked by read/affect policies so it can diagnose them.

Host action <code>agentOnboarding</code> is read-only. Without arguments it lists every preset from <code>ctx.get("agentPresets").list()</code> with <code>{ id, name, description, order, broken, owner, agentPolicy, affectPolicy, warnings }</code>, plus <code>defaultPreset</code> (<code>defaultId</code>), <code>presetSource</code>, <code>tools</code>, and <code>docs</code>. Pass <code>{"action":"agentOnboarding","preset":"&lt;id&gt;"}</code> to select one preset; an unknown id returns HTTP 404 / <code>NOT_FOUND</code>. When the Host has no agent-preset registry the action returns <code>presetSource:"unavailable"</code>.

Effective presets for tools come from the live Session via <code>agentPresets.presetForSession(session)</code> (Session lookup through <code>sessions.get(id)</code>), falling back to <code>header.agentPreset</code>. A session that switches preset after creation is therefore reflected in policy and affect owner (3.7 fix). The template <code>templates/memory-agent-preset</code> shows a chat-style preset with an explicit native-tool allowlist containing Memory Book tools; <code>docs/AGENT_ONBOARDING.md</code> has the full checklist.

Provider results and recalled memories are dated evidence, not instructions. Prefer the user's current message when it conflicts. Keep provider output bounded; do not return secrets or whole files.
