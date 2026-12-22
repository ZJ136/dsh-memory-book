# Privacy

Memory Book is a local-first plugin. The repository contains code, tests, and generic examples only. It must not contain a real memory store, session ids, conversation excerpts, credentials, or personal paths.

## What the plugin stores

By default the store is `$DSH_HOME/memory-book/memories.json` (on Windows, typically `%USERPROFILE%\.dsh\memory-book\memories.json`). The file can contain:

- long-term memory text, tags, notes, and sources (session ids, event sequence numbers, pet turn timestamps, quoted text);
- pet conversation episodes with user and pet reply text;
- memory exclusions (session ids and pet ids; `pets: ["*"]` means all pet memory is paused);
- deleted memories and pet excerpts in the trash (full original content, kept for 30 days by default);
- automatic snapshot files in `<store>-snapshots/` and any JSON files you export.

Treat this file as private user data. It is not encrypted at rest. Snapshots and exported JSON contain the same kinds of data. Protect the DSH home directory, backups, and export files accordingly. The plugin keeps at most 20 snapshots in the store directory.

## Sensitive-data handling

Before storing new or edited memory text, pet excerpts, source quotes/notes, evidence fields (titles, quotes, notes, paths and reference labels), and affect tags/notes, Memory Book detects high-confidence secret patterns (private keys, bearer/authorization headers, common API token prefixes, JWTs, password/token assignments) and replaces the matched values with `[REDACTED]`. Existing stores are redacted in memory on load. The detector is a best-effort safety net, not a guarantee: do not paste secrets into memories, and review exported JSON and snapshots. Archived memories are retained, not deleted; lifecycle maintenance is explicit. See README for the exact patterns and lifecycle behavior.

## Feedback, health, and external providers

Recall feedback counters (helpful/not helpful and lastAt) are stored on memory entries in the local store. Source-level feedback counters (source id, helpful/not helpful, lastAt) are stored in the local `sourceFeedback` map, included in exports, shown in health, and used to slightly prefer helpful sources in future round-robin ordering; they never rewrite the original source. Health diagnostics read the store stat, the snapshot directory listing, provider registry metadata, and aggregate counts; they do not leave the machine. Health is computed on demand (the UI refreshes it when expanded) and is cached in memory for at most 2 seconds; mutations invalidate that cache. External providers registered with ctx.memoryHub receive the query and context ids, and their returned snippets are shown like built-in results. Register only trusted local plugins as providers; a provider is responsible for its own data handling. Per-agent policies can restrict or disable unified-source reads, memory_search, memory_recall, and the legacy raw /search route when it has a session id.

## Affect partition

The optional top-level `affect` partition is separate from long-term memory entries and stats. It stores an owner/persona id, optional session id, a memory/persona/session target id, the agent's own salience (1-5), short tags, an optional redacted note, timestamps, optional expiry, and provenance metadata (`createdBy`, `updatedBy`, `revision`) recording whether the marker came from an agent tool, Host API or the manual form. A separate append-only `affectHistory` (last 500 events) stores action, source, target, revision and removed counts but never note text; it is included in export/import. The read-only injection preview composes the same factual/affect blocks in memory without writing memories, affect, or history. It may be written through the separate `ctx.memoryAffect` service, owner-scoped affect tools, Host API, or cleared in the UI. Those tools derive owner and session from the runtime context and cannot read, write, or clear another owner or another session. It is never returned by memory recall/search, never affects conflict detection, workbench, lifecycle, or memory counts, and is not included in snapshots' entries. The UI shows it in its own top-level tab and can remove one marker, clear the partition, or prune expired markers. Active markers are capped per owner (`maxAffectPerOwner`, default 200). Forgetting a memory, consolidation retirement, batch ignore, or purging trash removes annotations targeting that memory. The partition is included in separate `affect` export/import data and can be cleared without touching memory. Session exclusions prevent new affect writes tied to that session and clear its tied markers; clearing an exclusion does not recreate deleted annotations.

The opt-in dsh-pet read-only pilot (3.1) is off by default (`recallBudget.affectLimit: 0`). When enabled, the pet provider reads only that pet's own `pet:<petId>` markers: those targeting memories already returned for the current turn, plus those targeting the pet's own role/persona. It appends a separate bounded feelings block after the factual evidence block; owner-matched persona markers can be injected even when no factual memory was recalled. Other pets' and agents' affect is not read. Paused pets (including wildcard `*`) skip affect injection, and new affect writes under a paused pet owner are rejected; existing markers remain stored for later review. dsh-pet 0.4.14's provider contract has no affect write hook, so this pilot does not automatically infer or write pet feelings. Markers can be added manually from the Affect tab (or Host action markPetAffect) by an explicit user action; this writes only to that pet's own `pet:<petId>` owner and is subject to the same quota, pause and expiry rules.

For the read-only persona cards (3.2), Memory Book reads dsh-pet's user-level `main-config.jsonc`/`main-config.json` and `pet/*-config.jsonc` on demand (optional `dshPetDataDir` override). It uses only the pet display name, id and effective persona text (instance whisperPrompt, falling back to entry whisperPrompt). Persona text is shown locally in the Affect tab and is not copied into the Memory Book store or export, and the plugin never writes dsh-pet configuration. When user-level persona or pets are absent, Memory Book also reads dsh-pet's installed package default `assets/config.jsonc` for fallback (discovered under DSH_HOME profiles); the same precedence is instance > entry > built-in default > none. Default persona text is likewise only shown locally and never copied into the store. The preview panel is read-only and uses the same provider recall path with an empty system/history request.

## Read-only source search

The Search tab and the `memory_unified_search` tool can query other local DSH data on demand: raw session text, text files in the current session's workspace, the current session's Timeline task trees, and pet excerpts already in the Memory Book store. Searching itself does not persist copies or write source data into the Memory Book store. Clicking **Save as candidate** is an explicit write: the selected result snippet, identifiers, path/line or session/task references and other evidence are redacted and stored as a candidate awaiting review; repeating the save adds/deduplicates evidence. Saving is refused when the current session is excluded; episode capture also respects pet exclusions. Bounded in-memory caches for workspace search results and replayed Timeline trees last up to 5 seconds. Results are returned to the local dialog or the requesting agent like any other tool result. Workspace search skips hidden entries, symlinks, dependency/build directories, binaries, and files over 256 KiB, and is bounded to 1600 text files at depth 6. Timeline search reads task trees, not reports or private internals.

## Network and telemetry

The Memory Book plugin makes no network requests and has no telemetry. It uses DSH's local session-query service to search raw conversations and writes only the local store. Other DSH features (for example, a model provider receiving recalled evidence) have their own data flows; that is outside this plugin.

## Exclusions

Excluding a conversation hides its raw search results and memories whose sources are all from that conversation. Excluding a pet hides its episodes and pet-scoped memories and stops new capture. Exclusions are reversible and do not delete stored data. Forget moves items to the trash; empty the trash (or let them expire and purge) for actual deletion. Snapshots and exports are separate copies: remove them too if you need complete deletion. Raw DSH session history and dsh-pet's own memory store are separate and are not deleted by Memory Book's forget actions.

## Contributing safely

- Do not commit the store, logs, session dumps, screenshots with real content, tokens, personal paths, or real conversation ids.
- Use temporary stores and synthetic test text in tests.
- Run the tests and scan the diff before opening a pull request.
- If you include a vulnerability or privacy issue in a public report, describe the class of data exposed rather than pasting the data itself.