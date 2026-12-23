# Memory-enabled agent preset template

Package version 1.0.1; `engines.dsh` targets DSH 0.4.0-alpha.1. The preset was still active after the 0.4.0-alpha.1 upgrade.

This directory is a copyable DSH agent preset bundle. It declares the preset id `memory-agent` — a chat-style assistant with Memory Book recall/write tools and its own affect partition.

## Prepare

1. Copy this directory outside the repository (for example `%USERPROFILE%\Documents\dsh-memory-agent`).
2. Edit `package.json` `name` to a unique package name and edit `cordis.patch.yml` `config.id` to a unique preset id. Duplicate preset ids fail declaration loading.
3. Edit the persona `prefix` to describe your agent. Keep the memory-usage paragraph, or adapt it for your policy.
4. The template uses `@deepseek-ai/dsh-tool-registry-native` with an explicit `allow` list. Add or remove `memory_*` names as needed (the complete list is in `docs/AGENT_ONBOARDING.md` and in the Host export `MEMORY_AGENT_TOOL_NAMES`).
5. Install the directory as a DSH bundle from **Plugins → Add plugin**, or with `plugin_manager` `install_bundle` and its absolute path.
6. Create a **new** session/agent with the preset. Existing sessions keep the composition they started with.

The template allows only these Memory Book tools: `memory_recall`, `memory_search`, `memory_unified_search`, `memory_remember`, `memory_agent_context`, `memory_affect_get`, `memory_affect_mark`. Other Memory Book tools remain registered on the Host but are hidden from this preset's native tool registry; add them to `allow` if you want them.

## Verify

In the new agent session, call `memory_agent_context`. It should report your preset id, `persona:<preset>` owner, enabled/disabled policies, and memory counts without changing anything.

See [`docs/AGENT_ONBOARDING.md`](../../docs/AGENT_ONBOARDING.md) for the full checklist, policy configuration, prompt guidance, and troubleshooting.
