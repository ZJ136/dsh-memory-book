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

## Network and telemetry

The Memory Book plugin makes no network requests and has no telemetry. It uses DSH's local session-query service to search raw conversations and writes only the local store. Other DSH features (for example, a model provider receiving recalled evidence) have their own data flows; that is outside this plugin.

## Exclusions

Excluding a conversation hides its raw search results and memories whose sources are all from that conversation. Excluding a pet hides its episodes and pet-scoped memories and stops new capture. Exclusions are reversible and do not delete stored data. Forget moves items to the trash; empty the trash (or let them expire and purge) for actual deletion. Snapshots and exports are separate copies: remove them too if you need complete deletion. Raw DSH session history and dsh-pet's own memory store are separate and are not deleted by Memory Book's forget actions.

## Contributing safely

- Do not commit the store, logs, session dumps, screenshots with real content, tokens, personal paths, or real conversation ids.
- Use temporary stores and synthetic test text in tests.
- Run the tests and scan the diff before opening a pull request.
- If you include a vulnerability or privacy issue in a public report, describe the class of data exposed rather than pasting the data itself.