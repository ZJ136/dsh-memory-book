import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMemoryCore } from "../memory-core.js";
import { createMemoryHub } from "../memory-hub.js";

async function makeCore(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-v2-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "memories.json");
  return { core: createMemoryCore({ filePath: file, log: null }), file };
}

test("evidence is sanitized, merged, persisted, and provenance resolves consolidated originals", async (t) => {
  const { core, file } = await makeCore(t);
  const a = await core.remember({
    text: "用户喜欢薄荷茶",
    kind: "preference",
    evidence: [{ source: "session", sessionId: "s-1", eventSeq: 4, title: "偏好", quote: "password=hunter2" }],
  });
  assert.equal(a.entry.evidence.length, 1);
  assert.equal(a.entry.evidence[0].source, "session");
  assert.equal(a.entry.evidence[0].quote.includes("hunter2"), false);

  const updated = await core.update(a.entry.id, {
    evidence: [
      { source: "workspace", path: "notes.md", line: 3, title: "notes" },
      { source: "session", sessionId: "s-1", eventSeq: 4, title: "偏好", quote: "password=hunter2" },
    ],
  });
  assert.equal(updated.evidence.length, 2, "repeated evidence is deduplicated while new evidence is appended");
  const b = await core.remember({
    text: "用户喜欢薄荷茶。",
    kind: "preference",
    evidence: [{ source: "episode", petId: "main", quote: "主人说喜欢薄荷茶" }],
  });
  const consolidated = await core.createConsolidationCandidate([a.entry.id, b.entry.id], { text: "用户喜欢薄荷茶（整合）" });
  assert.ok(consolidated.entry.evidence.some((evidence) => evidence.source === "workspace" && evidence.path === "notes.md" && evidence.line === 3));
  assert.ok(consolidated.entry.evidence.some((evidence) => evidence.source === "memory" && evidence.refId === a.entry.id));
  await core.update(consolidated.entry.id, { status: "active" });

  const provenance = await core.getProvenance(consolidated.entry.id);
  assert.equal(provenance.consolidates.length, 2);
  assert.ok(provenance.consolidates.every((item) => item.status === "trash"));
  assert.ok(provenance.evidence.some((evidence) => evidence.source === "memory" && evidence.refId === b.entry.id && evidence.resolved && evidence.resolved.status === "trash"));

  const reloaded = createMemoryCore({ filePath: file, log: null });
  const persisted = await reloaded.getProvenance(consolidated.entry.id);
  assert.equal(persisted.evidence.length, provenance.evidence.length);
  assert.deepEqual(persisted.consolidates.map((item) => item.id).sort(), [a.entry.id, b.entry.id].sort());
});

test("source-level feedback is validated, persisted, exported, and influences Memory Hub order", async (t) => {
  const { core, file } = await makeCore(t);
  await assert.rejects(() => core.recordSourceFeedback("Bad Source!", "helpful"), /source feedback id must match/);
  await assert.rejects(() => core.recordSourceFeedback("workspace", "maybe"), /feedback must be helpful or not_helpful/);
  await core.recordSourceFeedback("workspace", "helpful");
  await core.recordSourceFeedback("workspace", "helpful");
  await core.recordSourceFeedback("memory", "helpful");
  await core.recordSourceFeedback("memory", "not_helpful");

  const stats = await core.stats();
  assert.equal(stats.sourceFeedbackHelpful, 3);
  assert.equal(stats.sourceFeedbackNotHelpful, 1);
  assert.equal(stats.sourceFeedback.workspace.helpful, 2);
  assert.equal(stats.sourceFeedback.memory.notHelpful, 1);

  const hub = createMemoryHub({
    sourceFeedback: () => core.getSourceFeedback(),
    baseSearch: async () => ({
      items: [
        { source: "memory", id: "m1", title: "Memory", snippet: "a", score: 1, meta: {} },
        { source: "workspace", id: "w1", title: "Workspace", snippet: "b", score: 1, meta: {} },
      ],
      counts: { memory: 1, workspace: 1 },
      sources: { memory: { available: true, count: 1 }, workspace: { available: true, count: 1 } },
      errors: [],
      workspace: { scanned: 1, totalMatches: 1, truncated: false },
      timelineTrees: 0,
      tookMs: 1,
    }),
  });
  const result = await hub.search({ query: "test", limit: 2 });
  assert.equal(result.items[0].source, "workspace", "a helpful source wins the round-robin tie");
  assert.equal(result.sourceFeedback.workspace.helpful, 2);

  const exported = await core.exportData();
  assert.equal(exported.sourceFeedback.workspace.helpful, 2);
  assert.equal(exported.sourceFeedback.memory.notHelpful, 1);
  const dir = path.dirname(file);
  const imported = createMemoryCore({ filePath: path.join(dir, "imported.json"), log: null });
  await imported.importData(exported, { mode: "replace", snapshot: false });
  assert.deepEqual(await imported.getSourceFeedback(), exported.sourceFeedback);
  const reloaded = createMemoryCore({ filePath: file, log: null });
  assert.equal((await reloaded.getSourceFeedback()).workspace.helpful, 2);
});
