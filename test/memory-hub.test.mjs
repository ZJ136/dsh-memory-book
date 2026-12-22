import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryHub, BUILTIN_PROVIDER_IDS } from "../memory-hub.js";

test("Memory Hub registers external providers, routes by source, and applies per-agent/session read policies", async () => {
  let baseCalls = 0;
  const baseSearch = async (payload) => {
    baseCalls += 1;
    return {
      ok: true,
      items: (payload.sources || []).includes("memory") ? [{ source: "memory", id: "memory:1", title: "Memory result", snippet: "ok", meta: {} }] : [],
      counts: { memory: (payload.sources || []).includes("memory") ? 1 : 0 },
      sources: { memory: { available: true, count: 1 } },
      errors: [],
      workspace: { scanned: 0, totalMatches: 0, truncated: false },
      timelineTrees: 0,
      tookMs: 1,
    };
  };
  const hub = createMemoryHub({
    baseSearch,
    agentPolicies: {
      default: { sources: ["memory", "custom"], maxResults: 2 },
      "preset:restricted": { sources: ["custom"], maxResults: 1 },
      "session:blocked": { enabled: false },
    },
  });
  assert.deepEqual(hub.listProviders().filter((provider) => provider.kind === "builtin").map((provider) => provider.id), [...BUILTIN_PROVIDER_IDS]);
  let disposed = false;
  const dispose = hub.registerProvider({
    id: "custom",
    label: "Custom provider",
    recall: async (query) => [
      { id: "c1", title: "Custom " + query, snippet: "custom snippet 1" },
      { id: "c2", title: "Custom two", snippet: "custom snippet 2" },
    ],
  });
  assert.equal(hub.listProviders().some((provider) => provider.id === "custom" && provider.kind === "external"), true);
  assert.throws(() => hub.registerProvider({ id: "memory", recall: async () => [] }), /reserved/);
  assert.throws(() => hub.registerProvider({ id: "custom", recall: async () => [] }), /already registered/);

  const normal = await hub.search({ query: "测试", limit: 10 }, {});
  assert.equal(normal.items.length, 2);
  assert.equal(normal.counts.memory, 1);
  assert.equal(normal.counts.custom, 1);
  assert.equal(normal.policy.applied.includes("default"), true);
  assert.equal(baseCalls, 1);

  const restricted = await hub.search({ query: "测试", limit: 10 }, { agentPreset: "restricted" });
  assert.equal(restricted.items.every((item) => item.source === "custom"), true);
  assert.equal(restricted.items.length, 1);
  assert.equal(restricted.policy.sources.includes("memory"), false);
  assert.equal(restricted.policy.sources.includes("custom"), true);
  assert.equal(restricted.policy.applied.includes("preset:restricted"), true);
  assert.equal(baseCalls, 1, "a restricted preset must not call the built-in source search");

  const blocked = await hub.search({ query: "测试", limit: 10 }, { sessionId: "blocked" });
  assert.equal(blocked.items.length, 0);
  assert.equal(blocked.policy.enabled, false);
  assert.equal(baseCalls, 1);

  disposed = dispose();
  assert.equal(disposed, undefined);
  assert.equal(hub.listProviders().some((provider) => provider.id === "custom"), false);
  const afterDispose = await hub.search({ query: "测试", limit: 10 }, {});
  assert.equal(afterDispose.items.every((item) => item.source !== "custom"), true);
});

test("Memory Hub isolates external provider failures and labels sources", async () => {
  const hub = createMemoryHub({ baseSearch: async () => ({ ok: true, items: [], counts: {}, sources: {}, errors: [] }) });
  hub.registerProvider({ id: "broken", recall: async () => { throw new Error("provider offline"); } });
  hub.registerProvider({ id: "good", recall: async () => ({ items: [{ id: "g1", title: "Good", snippet: "kg" }] }) });
  const result = await hub.search({ query: "x", limit: 5 }, {});
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].source, "good");
  assert.equal(result.errors.some((entry) => entry.source === "broken" && entry.error === "provider offline"), true);
  assert.equal(result.sources.good.count, 1);
  assert.equal(result.sources.broken.error, "provider offline");
});
