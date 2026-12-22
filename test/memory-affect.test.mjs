import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMemoryCore } from "../memory-core.js";

async function makeCore(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-affect-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "memories.json");
  return { core: createMemoryCore({ filePath: file, log: null }), file };
}

test("affect is a separate, redacted partition that never changes memory stats or entries", async (t) => {
  const { core } = await makeCore(t);
  const memory = await core.remember({ text: "用户喜欢薄荷茶", kind: "preference", importance: 2 });
  const beforeEntry = await core.get(memory.entry.id);
  const beforeStats = await core.stats();
  const beforeRecall = await core.recallDetailed({ query: "薄荷茶" });
  const marked = await core.markAffect({
    owner: "persona:maid",
    sessionId: "s-1",
    targetType: "memory",
    targetId: memory.entry.id,
    salience: 5,
    tags: ["important-to-me", "warm", "password=abc12345"],
    note: "password=hunter2 我觉得这条很温暖",
  });
  assert.equal(marked.created, true);
  assert.match(marked.record.id, /^aff_/);
  assert.equal(marked.record.salience, 5);
  assert.equal(marked.record.tags.includes("important-to-me"), true);
  assert.equal(JSON.stringify(marked.record).includes("hunter2"), false);
  assert.equal(JSON.stringify(marked.record).includes("abc12345"), false);
  assert.deepEqual(await core.get(memory.entry.id), beforeEntry, "the memory entry stays byte-for-byte equal");
  assert.deepEqual(await core.stats(), beforeStats, "affect never changes memory stats or recall counters");
  assert.deepEqual(await core.recallDetailed({ query: "薄荷茶" }), beforeRecall, "affect never changes factual recall or its explanation");

  const updated = await core.markAffect({ owner: "persona:maid", sessionId: "s-1", targetType: "memory", targetId: memory.entry.id, salience: 2, tags: ["warm"] });
  assert.equal(updated.created, false);
  assert.equal(updated.record.id, marked.record.id);
  assert.equal(updated.record.salience, 2);
  assert.deepEqual(updated.record.tags, ["warm"]);
  const otherSession = await core.markAffect({ owner: "persona:maid", sessionId: "s-2", targetType: "memory", targetId: memory.entry.id, salience: 4 });
  assert.notEqual(otherSession.record.id, updated.record.id);

  assert.equal((await core.listAffect({ owner: "persona:maid" })).length, 2);
  assert.equal((await core.listAffect({ targetId: memory.entry.id })).length, 2);
  const summary = await core.getAffectSummary();
  assert.equal(summary.total, 2);
  assert.equal(summary.active, 2);
  assert.equal(summary.byOwner["persona:maid"], 2);

  const expired = await core.markAffect({ owner: "persona:butler", targetType: "persona", salience: 1, expiresAt: Date.now() - 1 });
  assert.equal((await core.listAffect({})).some((record) => record.id === expired.record.id), false);
  assert.equal((await core.listAffect({ includeExpired: true })).some((record) => record.id === expired.record.id), true);
  assert.equal((await core.getAffectSummary()).expired, 1);

  const exported = await core.exportData();
  assert.equal(exported.affect.length, 3);
});

test("affect targeting an excluded or missing memory is rejected, clear is filtered, and forgetting a memory cascades", async (t) => {
  const { core, file } = await makeCore(t);
  const memory = await core.remember({ text: "用户喜欢薄荷茶", kind: "preference" });
  await assert.rejects(() => core.markAffect({ owner: "persona:maid", targetId: "mem_missing", salience: 5 }), /memory not found/);
  await assert.rejects(() => core.markAffect({ owner: "bad owner", targetId: memory.entry.id }), /affect owner must match/);
  await assert.rejects(() => core.clearAffect({}), /requires all:true or a filter/);

  const first = await core.markAffect({ owner: "persona:maid", targetId: memory.entry.id, salience: 5, tags: ["important-to-me"] });
  await core.markAffect({ owner: "persona:butler", targetId: memory.entry.id, salience: 2 });
  let listed = await core.listAffect({ targetType: "memory" });
  assert.equal(listed.length, 2);
  assert.equal(listed[0].id, first.record.id, "higher agent salience sorts first");
  assert.equal((await core.clearAffect({ owner: "persona:maid" })).removed, 1);
  listed = await core.listAffect({ targetType: "memory" });
  assert.equal(listed.length, 1);
  assert.equal(listed[0].owner, "persona:butler");

  const exported = await core.exportData();
  assert.equal(exported.affect.length, 1);
  const imported = createMemoryCore({ filePath: path.join(path.dirname(file), "imported.json"), log: null });
  await imported.importData(exported, { mode: "replace", snapshot: false });
  assert.equal((await imported.listAffect({})).length, 1);

  await core.markAffect({ owner: "persona:maid", sessionId: "s-exclude", targetType: "session", salience: 3 });
  assert.equal((await core.listAffect({ sessionId: "s-exclude" })).length, 1);
  await core.setExclusion("session", "s-exclude", true);
  assert.equal((await core.listAffect({ sessionId: "s-exclude" })).length, 0, "excluding a session clears affect annotations tied to it");
  await core.setExclusion("session", "s-exclude", false);
  assert.equal((await core.listAffect({ sessionId: "s-exclude" })).length, 0, "re-including a session does not recreate deleted affect annotations");

  await core.forget(memory.entry.id);
  assert.equal((await core.listAffect({})).length, 0, "forgetting a memory clears its affect annotations");
  assert.equal((await core.listAffect({ includeExpired: true })).length, 0);
  assert.equal((await core.stats()).active, 0, "the affect cleanup does not change the memory lifecycle");
});


test("confirming a consolidation clears affect markers on retired originals but keeps the candidate's own markers", async (t) => {
  const { core } = await makeCore(t);
  const like = await core.remember({ text: "我喜欢猫", kind: "preference" });
  const dislike = await core.remember({ text: "我不喜欢猫", kind: "preference" });
  await core.markAffect({ owner: "persona:maid", targetId: like.entry.id, salience: 5 });
  await core.markAffect({ owner: "persona:maid", targetId: dislike.entry.id, salience: 4 });
  const candidate = await core.createConsolidationCandidate([like.entry.id, dislike.entry.id], { text: "用户现在不喜欢猫" });
  await core.markAffect({ owner: "persona:maid", targetId: candidate.entry.id, salience: 3 });
  await core.update(candidate.entry.id, { status: "active" });

  const records = await core.listAffect({});
  assert.equal(records.length, 1, "only the active consolidation keeps its affect marker");
  assert.equal(records[0].targetId, candidate.entry.id);
  assert.equal(records.some((record) => record.targetId === like.entry.id || record.targetId === dislike.entry.id), false);
});
