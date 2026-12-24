# Changelog

## 3.7.3

- Keep hidden companion daily threads out of Memory Book session discovery. `indexedSearch`, fallback `memory_search`, the unified-search session source, and the client recent-session/session-result filters now exclude `origin: "side"` sessions as well as subagents. These threads remain available only through the companion panel; episodes and memories captured from the turn are unaffected. Regression tests cover indexed unified search and fallback literal search. 68 tests pass.
- The pet conversation excerpt list already returned newest-first and was limited to the latest 8; it needed no chat-style auto-scroll. Version 3.7.3.

## 3.7.2

- Coordinate with dsh-pet-companion and dsh-companion on semantic memory ownership. A companion-generated turn now carries an optional internal `companionManagedMemory` capture hint through the dsh-pet bridge. The Memory Book pet provider still records the transcript episode, but skips its heuristic candidate/explicit extraction for that turn because the companion already handles memory tools and whisper-reply capture. Native pet turns and callers that omit the hint keep the previous behavior.
- This removes duplicate candidates and notes across scopes: the same owner reply no longer becomes both `pet:<id>` and `user` candidates. Real-core regression covers one episode + one relationship event + one user-scope candidate only. Version 3.7.2; 67 tests pass.

## 3.7.1

- Add DSH `0.4.0-alpha.1` to `engines.dsh` so the bundle is no longer refused by the upgraded runtime; version bump only, no runtime API changes were needed.
- Re-verified on DSH 0.4.0-alpha.1: Memory Book dialog opened, `memory_agent_context` and `memory_recall` tools responded, and the still-active memory-agent preset kept its tool registry.

## 3.7.0

- Add read-only `memory_agent_context` agent tool: reports the current agent preset, derived affect owner, effective read/affect policies, memory counts and the Memory Book tool list (exported as MEMORY_AGENT_TOOL_NAMES). It is never blocked by read/affect policies so it can diagnose them.
- Add read-only Host action `agentOnboarding`: lists DSH agent presets (`agentPresets.list()`) with `owner`, merged `agentPolicy`/`affectPolicy`, and warnings (broken preset, disabled search/affect, excluded memory source); optional `preset` filter returns 404/NOT_FOUND for unknown ids and returns `presetSource:"unavailable"` when no registry exists.
- Fix preset resolution for sessions that switch preset after creation: prefer the live `agentPresets.presetForSession(session)` projection (session looked up through `sessions.get(id)`) instead of the stale `header.agentPreset`; header remains the fallback. Affect owner and preset policies now follow the current preset. Verified live: memory-agent session reported `agentPreset: memory-agent`, `affectOwner: persona:memory-agent` after the fix.
- Fix the pre-migration snapshot to clone the legacy state at load time and snapshot that copy before the first write mutates state. Without this, a first write (for example markAffect) could be included in the supposedly pre-migration snapshot. Regression test added.
- Add `docs/AGENT_ONBOARDING.md` (checklist, persona memory protocol, policy config, readiness API, troubleshooting) and a copyable `templates/memory-agent-preset` bundle (chat-style preset with an explicit native-tool allowlist for Memory Book tools). Add template alignment test; 66 tests pass.
- Stability validation for 3.6/3.7: 62-test suite repeated three times, 6-instance concurrent stress (150 memories + 60 affect writes, no lost writes/lock/temp leftovers), live UI reload, Memory Book dialog smoke, and new agent session end-to-end `memory_agent_context` + `memory_recall` calls.

## 3.6.0

- Add cross-process store locking: write operations acquire a sibling `<store>.lock` file (exclusive create, heartbeat, stale-lock recovery after lockStaleMs, wait up to lockTimeoutMs then STORE_BUSY). Reads stay lock-free but compare disk signatures and reload external writes; writes also refresh before mutating. New core/Host options lockTimeoutMs (default 15000) and lockStaleMs (default 30000).
- Legacy combined-store migration is now deferred to the first write: reads of a legacy store no longer rewrite files. Before migrating, Memory Book writes a `pre-migration` snapshot. `clearAffect` and `clearAffectHistory` also snapshot first and return `snapshotPath` (no-op clears do not snapshot). Persist writes the memory file before the affect file so orphaned affect records are filtered on reload.
- Performance: cache each entry/episode search text in a WeakMap (invalidated by text/tags/kind/scope identity) and normalize the query once per search instead of per entry. Synthetic 4000-entry benchmark: list 3.631 -> ~1.0-1.2 ms/call, recall 7.876 -> ~2.6-2.8 ms/call (local measurements, includes signature checks; run `npm run bench`). Add scripts/benchmark.mjs and `npm run bench`.
- Add GitHub Actions CI (ubuntu/windows x Node 22/24) running syntax checks, `node --test`, and `npm pack --dry-run`; tag pushes create a GitHub Release with an attached git bundle. Add `npm run check`.
- Add tests for concurrent core instances (no lost memory/affect writes), cross-instance read refresh, lock timeout/stale recovery, pre-migration/pre-clear snapshots, corrupt affect file recovery, and search-cache invalidation. 62 tests pass.

## 3.5.0

- Split affect storage: affect records and affectHistory now live in the sibling `<store>-affect.json` file (default memories-affect.json), while memories.json no longer stores affect fields. Loading a legacy combined store migrates it on first load; snapshots remain full-state backups; export/import still includes affect and history. Persist skips rewriting an unchanged domain file to reduce write amplification.
- Add per-owner rolling write limit maxAffectWritesPerMinute (default 60, 0 disables) with AFFECT_RATE_LIMIT; only successful writes count, and rate-limit state is in memory.
- Add affectPolicies read/write policy config (default, preset:<name>, session:<id>; merged default -> preset -> session) enforced by memory_affect_get/mark/forget. enabled:false disables both directions. Trusted Host/core callers are not restricted.
- Add maxAffectHistory (default 500, 0 disables recording) and clearAffectHistory core/Host action plus a two-step Clear history button in the Affect tab. Clearing history does not create another history event; new writes still work after clearing.
- Add affectStore path/bytes/modifiedAt to health diagnostics, and document split files, policy, limits, migration, and history clearing. 57 tests pass.

## 3.4.0

- Add append-only affect history (affectHistory, last 500 events) with created/updated/forgotten/cleared/cascade/imported actions. History records action, source, target, revision and removed counts, never note text. It persists, survives reload, is exported/imported, and is exposed by core getAffectHistory and Host affectHistory.
- Add read-only pet injection preview: provider previewPetRecall plus Host petAffectPreview and an Affect-tab preview panel showing the exact factual/affect blocks for the selected pet and query without writing data. It reports enabled/paused state and uses the normalized recall budget.
- Add Edit for editable pet-owned memory/persona affect records: opens the manual form prefilled with pet, target type, target, salience, tags and note, then upserts through the existing manual bridge.
- Add dsh-pet built-in default persona fallback: dsh-pet-profile.js discovers the installed package under DSH_HOME profiles, reads assets/config.jsonc and falls back to its whisperPrompt/pets when user config omits persona or pets. Instance > entry > built-in default > none; explicit empty user persona overrides default. Profile cards show the default source label.
- Add tests for history actions/sources/cascade/reload, Host affectHistory/preview read-only/paused preview, package default discovery/fallback and empty override; 54 tests pass.

## 3.3.0

- Add affect provenance metadata: records now carry createdBy, updatedBy, and revision. Host markAffect defaults source=host, manual pet form writes source=manual, and memory_affect_mark writes source=agent; an update without a source preserves the previous source. Legacy records remain readable and get provenance when updated; persisted records are sanitized without dropping provenance (reload regression tested).
- Affect tab now shows source/revision badges, filters markers by owner when multiple owners exist, and shows the current pet affect injection status (enabled/disabled, limit, max chars) from petProfiles. Owner filtering is local and does not change stored records.
- The manual pet form now supports targetType memory or persona. Provider recall now includes owner-matched persona-target affect (pet's feelings about its own role/persona) alongside recalled-memory affect, even when no factual memories were recalled; it is still opt-in and remains a separate block. The profile card shows persona-target marker counts.
- Keep default-off behavior and factual memory isolation. Add tests for provenance/revision, petProfiles injection status, persona-target injection and filtering; 52 tests pass.

## 3.2.0

- Add dsh-pet-profile.js (./pet-profile export): a read-only reader for dsh-pet user persona settings. It parses JSONC, mirrors instance-then-entry whisperPrompt fallback, includes pet pack configs, returns name/owner/persona/source, and never copies persona text into Memory Book. Only user-level config is read (no package default fallback).
- Add Host actions petProfiles and markPetAffect. markPetAffect requires a valid petId and derives owner pet:<petId>; it supports memory and persona targets and is subject to affect quota, pause/exclusion, validation and expiry rules.
- Affect tab now shows read-only dsh-pet persona cards (with display names and owner labels) and a manual "Add pet affect marker" form for explicit user writes. This is a manual bridge only: dsh-pet 0.4.14 still has no native affect write hook and no automatic emotion inference is added.
- Add optional config dshPetDataDir (default DSH_PET_DATA_DIR or $DSH_HOME/dsh-pet). Add tests for JSONC, persona fallback, pet packs, Host actions, invalid/paused pet rejection; 50 tests pass.

## 3.1.0

- Add an opt-in read-only dsh-pet affect pilot: with recallBudget.affectLimit > 0 the pet provider reads its own pet:<petId> affect records and appends a separate, bounded feelings block for already-recalled memories. Defaults to 0 (off); maxAffectChars defaults to 280.
- Respect pet pause/exclusion for affect: paused or wildcard-paused pets receive no affect context, new affect writes with owner pet:<id> are rejected with EXCLUDED, and existing markers are preserved.
- Keep factual memory untouched: pet affect never changes recall selection/order, memory text, stats, workbench, or conflicts; it only adds expression context after the factual evidence block.
- Add ownerForPet helper and pet-affect tests; 45 tests pass. dsh-pet 0.4.14 exposes recall/capture/generate only, so no native pet affect write hook exists yet; pet affect can be pre-seeded through the Host markAffect API.

## 3.0.0

- Add memory-affect.js and the separate ctx.memoryAffect service facade (also exported as ./affect): owner-required mark/list/clearOwn, getContext (current session plus owner-wide persona markers), forgetOwn, pruneExpired, and summary. It never exposes a cross-owner or global clear to agents.
- Add owner-scoped tools memory_affect_get, memory_affect_mark, and memory_affect_forget. Owner and session are derived from runtime context (session header agentPreset plus session id); there is no owner argument. Tools cannot read/write other owners and cannot forget another session's marker. All records stay in the isolated affect partition.
- Add configurable active affect quota maxAffectPerOwner (default 200). Updating an existing marker is allowed at the limit; new active records throw AFFECT_LIMIT. getAffectSummary reports limit, and clearAffect supports expiredOnly to prune expired markers (exposed in the UI).
- Add service/tool/quota tests; 42 tests pass. dsh-pet integration remains deferred.

## 2.1.1

- Fix affect cascade when a consolidation candidate is confirmed: retired original memories now have their affect annotations removed by retireConsolidated, while the active consolidation keeps its own markers.
- Add regression coverage; 39 tests pass.

## 2.1.0

- Add a separate top-level affect partition: owner/persona, optional session, targetType memory/persona/session with targetId, agent salience 1-5, tags, optional redacted note, expiry, createdAt/updatedAt. It is not part of entries or stats.
- Add core markAffect, listAffect, forgetAffect, clearAffect, getAffectSummary APIs, with upsert per owner/session/target, filters, expiry, redaction, and a 1000-record bound.
- Add Host actions listAffect, markAffect, forgetAffect, clearAffect and a separate health.affect summary. Read paths, recall, conflicts, workbench, memory stats, and snapshot entries never include affect records.
- Forget, bulk-ignore, and trash purge cascade-clean annotations targeting removed memories. Export/import includes affect separately; replace restores it and merge adds only unique records.
- Add Affect as its own top-level Memory Book tab (not inside Long-term memory): records, owner/session, agent priority, tags, note, memory preview, expiry, remove, two-step clear-all. No agent tools are wired in this release; the core/Host API is ready for later persona integration.
- 38 tests pass; live UI verified the three top-level tabs and the separate affect tab.

## 2.0.0

- Add provenance evidence on memories: sanitized, deduplicated references for sessions/events, workspace paths and lines, Timeline tasks, pet excerpts, providers, and derived memories. Show evidence in memory cards, add core getProvenance, route provenance, and memory_provenance tool. Consolidations carry inherited evidence and resolvable original-memory references.
- Add Save as candidate on unified results. The new saveSearchResult action stores an editable-review candidate (never active) with the result evidence; repeated captures merge evidence.
- Add a pending workbench (workbench action/UI) counting candidates, potential conflicts, expired trash, and stale unpinned active memories, with refresh, show-conflicts, purge-expired, and archive-stale actions.
- Confirming a candidate now returns conflictWarnings (single and bulk); the UI opens the conflict panel and explains the warning without auto-merging or blocking.
- Add source-level helpful/not-helpful feedback: recordSourceFeedback/getSourceFeedback core APIs, sourceFeedback route, memory_source_feedback tool, search-result controls, health totals, export/import persistence, and a slight round-robin ordering preference for helpful sources.
- Add memory_provenance and memory_source_feedback tools; extend health with sourceFeedback; update README/PRIVACY/SDK.
- 35 tests pass; live UI verified workbench, Save as candidate, evidence display, ignore/trash cleanup and a clean store.

## 1.1.0

- Merge the Raw recall and Unified sources tabs into one Search view; long-term memory management remains the separate tab.
- Make Memory Hub read policies cover memory_search, memory_recall, and the legacy raw /search route (when a session id is supplied), including source allowlists, maxResults, and enabled:false. The same policy still governs the unified action and memory_unified_search.
- Make health snapshots lazy: list keeps health for compatibility, mutations no longer include health, and a health action serves the refreshable Health overview. Health reuses the snapshot stats instead of calling core.stats twice and caches for up to 2 seconds; mutations invalidate the cache.
- Run the five built-in unified sources concurrently while keeping per-source error isolation. Add bounded short-TTL caches for workspace searches and replayed Timeline trees.
- Add Host coverage for read-tool policies and lazy health; 31 tests pass.

## 1.0.0

- Add Memory Hub (ctx.memoryHub): external read-only provider registration, built-in/external source routing, round-robin interleaving, independent provider errors, and per-agent/session read policies (agentPolicies default/preset/session: sources, maxResults, enabled).
- Add health snapshot and dialog Health overview: store path/size, counts, snapshot count, provider registry, lifecycle thresholds, and feedback totals.
- Add helpful/not-helpful recall feedback in the UI and via memory_feedback/route; bounded feedback boost in recallDetailed and recallHybrid, plus feedback reasons and stats.
- Add memory-hub.js, ./hub export, docs/PROVIDER_SDK.md provider SDK guide, and Host/hub/feedback tests.
- 30 tests pass; verified Health overview live in the DSH dialog.

## 0.6.0

- Add sensitive-token detection and redaction for memory writes, edits, pet excerpts, source quotes/notes, and legacy stores; expose scanSensitive/redactSensitive and a redacted UI notice.
- Add heuristic conflict detection (opposite, different value, near duplicate, overlap), reviewable consolidation candidates, and reversible retirement of originals on confirmation.
- Add explicit lifecycle maintenance: purge expired trash and archive stale unpinned active memories (staleAfterDays default 180).
- Add optional recallHybrid with cosine similarity and weighted lexical/vector ranking; fall back to lexical when embeddings are unavailable.
- Add Conflicts & consolidation UI section, memory_find_conflicts / memory_consolidate / memory_lifecycle tools, route actions, and config wiring.
- Add four advanced core tests plus a Host integration test; 26 tests pass.

## 0.5.0

- Add read-only unified source search across long-term memory, raw sessions, the current workspace text files, the current session Timeline task trees, and pet excerpts.
- Add bounded workspace search (hidden/dependency/build files skipped; 256 KiB file cap; 1600-file scan cap) and Timeline tree/import/remove replay.
- Add the Unified sources tab with per-source counts, source badges, workspace path and line metadata, Timeline status, availability notes, partial errors, and open-session actions.
- Add `memory_unified_search` agent tool and `unified` Memory route action with optional source subset and independent source errors.
- Add workspace/Timeline adapter tests, a Host integration test, and a third UI tab; 21 tests pass.

## 0.4.0

- Make forgetting reversible: entries and pet excerpts move to a trash with a 30-day default retention (`trashRetentionDays`), restore, duplicate merging, expiry reporting, selective/all purge, and a UI trash panel with two-step empty.
- Add JSON export/import (merge or replace), automatic snapshots before imports, snapshot rotation, a 4 MB import limit, and a Backup & restore panel in the Memory dialog.
- Add bulk candidate review (confirm all / ignore all with confirmation) and trash-aware health stats.
- Add `recallDetailed()` with score and match reasons; `memory_recall` now shows why each memory was chosen.
- Add configurable dsh-pet recall budgets (`memoryLimit`, `episodeLimit`, `maxChars`, `maxMemoryChars`, `maxEpisodeChars`) and a `memory_restore` tool.
- Add Host route/tool tests and six new core tests; 18 tests pass.

## 0.3.1

- Make the pet memory pause control always visible in the Memory scope panel when dsh-pet is connected, even before any pet history exists.
- Add a master "Pause all pet memory" / "Resume all pet memory" switch. Pausing all atomically replaces individual pet pauses with a `*` gate; resuming all clears every pet exclusion.
- Keep per-pet pause/resume controls below the master switch, with all-paused and partly-paused states and distinct notices.
- Add wildcard pet exclusion tests and matching zh/en labels.

## 0.3.0

- Add per-conversation memory exclusions: a Memory scope panel toggles the current DSH conversation, lists excluded conversations, and lets you include them again.
- Add per-pet memory pause/resume for dsh-pet conversations. Paused pets are not captured and their episodes and pet-scoped memories are hidden.
- Exclusions now apply across the Memory tab, long-term recall, raw session search, and the pet provider. Excluded-session `memory_remember` calls are refused with a clear explanation.
- Hidden counts and an empty-state explanation make exclusion effects visible. Nothing is deleted by an exclusion.
- Add a standalone Node test suite and a client dictionary test.
- Add MIT license, privacy notes, package metadata, and a clean release repository.

## 0.2.0

- Add the local Memory Core (curated entries, candidates, episodes, sources, scopes, pinned recall).
- Add the Memory Book dialog's long-term memory tab, memory CRUD, candidate confirmation, and pet excerpt forgetting.
- Add `memory_recall`, `memory_remember`, and `memory_forget` tools.
- Register the optional `memory-book` provider with dsh-pet.
- Add pet episode capture, heuristic candidate extraction, and source-grounded recall evidence.
- Keep raw session search and add the 原文检索 / Raw recall tab.

## 0.1.0

- Initial Memory Book composer dock and raw session search.