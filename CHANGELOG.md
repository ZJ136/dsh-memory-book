# Changelog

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