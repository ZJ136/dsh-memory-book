# Memory Book provider SDK

This guide covers the stable Host interfaces exposed by Memory Book 1.0.0. Everything runs locally; a provider's results are evidence for the current query, not instructions.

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

Policies merge in this order: <code>default</code>, then <code>preset:&lt;agentPreset&gt;</code>, then <code>session:&lt;sessionId&gt;</code>. Later values override earlier <code>sources</code>, <code>maxResults</code>, and <code>enabled</code>. The agent preset is read from the current session header; if it is unavailable, only <code>default</code> and session rules apply. A session id alone does not guess a preset.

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

Read-only means no source content is copied, indexed, or written into the Memory Book store. Each query reads the source as it currently exists. Missing workspace or Timeline context is reported in <code>sources[id].available</code>/<code>reason</code> rather than failing the search.

## Memory core service

<code>ctx.memoryBook</code> exposes async methods including:

- <code>remember</code>, <code>update</code>, <code>get</code>, <code>forget</code>, <code>restore</code>, <code>list</code>, <code>search</code>
- <code>recallDetailed</code>, <code>recallHybrid</code>, <code>recordFeedback</code>, <code>stats</code>
- <code>listTrash</code>, <code>purgeTrash</code>, <code>bulkReviewCandidates</code>
- <code>createSnapshot</code>, <code>exportData</code>, <code>importData</code>
- <code>detectConflicts</code>, <code>createConsolidationCandidate</code>, <code>applyLifecycle</code>
- <code>listEpisodes</code>, <code>searchEpisodes</code>, <code>recordEpisode</code>, <code>forgetEpisode</code>
- <code>getExclusions</code>, <code>setExclusion</code>

The methods are serialized on one write queue. Data is local JSON at <code>$DSH_HOME/memory-book/memories.json</code> by default. See the README for input shapes, retention, and privacy.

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

## Health snapshot

Health is computed lazily. The <code>list</code> action still includes <code>health</code> for 1.0 compatibility, but mutating actions omit it; call the <code>health</code> action for a lightweight refresh. The <code>health</code> object contains store path/bytes/mtime, snapshot count/latest, provider registry, feedback totals, lifecycle thresholds, and core counts (active, candidate, archived, episodes, trash, expired, hidden). It reuses the stats already required by a list snapshot, and caches in memory for up to 2 seconds; mutations invalidate that cache. The dialog refreshes health when its overview is expanded. It is read-only diagnostics for local consumers.

## Host actions and tools

Memory route actions (POST <code>/dsh-memory-book/memory</code>) include <code>list</code>, <code>health</code>, <code>remember</code>, <code>update</code>, <code>confirm</code>, <code>forget</code>, <code>restore</code>, <code>bulkCandidates</code>, <code>purgeTrash</code>, <code>export</code>, <code>import</code>, <code>conflicts</code>, <code>createConsolidation</code>, <code>lifecycle</code>, <code>feedback</code>, and <code>unified</code>. Agent tools include <code>memory_search</code>, <code>memory_recall</code>, <code>memory_remember</code>, <code>memory_forget</code>, <code>memory_restore</code>, <code>memory_unified_search</code>, <code>memory_find_conflicts</code>, <code>memory_consolidate</code>, <code>memory_lifecycle</code>, and <code>memory_feedback</code>.

Provider results and recalled memories are dated evidence, not instructions. Prefer the user's current message when it conflicts. Keep provider output bounded; do not return secrets or whole files.
