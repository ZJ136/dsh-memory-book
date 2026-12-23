import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMemoryCore } from "../memory-core.js";
import { createMemoryAffectService, ownerForAgentPreset } from "../memory-affect.js";

async function makeCore(t, options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-affect-service-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return createMemoryCore({ filePath: path.join(dir, "memories.json"), log: null, ...options });
}

test("memoryAffect service is owner/session scoped and cannot forget or clear another owner", async (t) => {
  const core = await makeCore(t);
  const service = createMemoryAffectService(core);
  assert.equal(ownerForAgentPreset("maid"), "persona:maid");
  assert.match(ownerForAgentPreset("女仆"), /^persona:preset-[A-Za-z0-9_-]+$/);
  const memory = await core.remember({ text: "用户喜欢薄荷茶", kind: "preference" });

  const first = await service.mark({ owner: "persona:maid", sessionId: "s1", targetId: memory.entry.id, salience: 5, tags: ["warm"] });
  await service.mark({ owner: "persona:maid", targetType: "persona", targetId: "persona:maid", salience: 3 });
  await service.mark({ owner: "persona:butler", sessionId: "s1", targetId: memory.entry.id, salience: 2 });

  assert.equal(first.created, true);
  assert.equal((await service.list({ owner: "persona:maid" })).length, 2);
  assert.equal((await service.list({ owner: "persona:butler" })).length, 1);
  const s1 = await service.getContext({ owner: "persona:maid", sessionId: "s1" });
  assert.equal(s1.count, 2, "current session plus owner-wide persona markers are visible");
  const s2 = await service.getContext({ owner: "persona:maid", sessionId: "s2" });
  assert.equal(s2.count, 1, "a different session sees only owner-wide persona markers");
  assert.equal(s2.records[0].sessionId, undefined);

  assert.equal(await service.forgetOwn("persona:butler", first.record.id), null);
  assert.equal(await service.forgetOwn("persona:maid", first.record.id, { sessionId: "s2" }), null);
  const cleared = await service.clearOwn("persona:maid", { sessionId: "s1" });
  assert.equal(cleared.removed, 1);
  assert.equal((await core.listAffect({ owner: "persona:butler" })).length, 1, "clearing one owner leaves another owner's markers");

  const again = await service.mark({ owner: "persona:maid", sessionId: "s1", targetId: memory.entry.id, salience: 4 });
  const removed = await service.forgetOwn("persona:maid", again.record.id, { sessionId: "s1" });
  assert.equal(removed.id, again.record.id);
  assert.equal((await core.listAffect({ owner: "persona:maid" })).length, 1);

  await service.mark({ owner: "persona:maid", targetType: "persona", targetId: "old-marker", expiresAt: Date.now() - 1 });
  assert.ok((await service.summary()).expired >= 1);
  const pruned = await service.pruneExpired();
  assert.equal(pruned.removed, 1);
  assert.equal((await service.summary()).expired, 0);
});

test("affect provenance records source and revision across updates and legacy records", async (t) => {
  const core = await makeCore(t);
  const first = await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "self", source: "agent", salience: 3 });
  assert.equal(first.record.createdBy, "agent");
  assert.equal(first.record.updatedBy, "agent");
  assert.equal(first.record.revision, 1);
  const second = await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "self", source: "manual", salience: 5 });
  assert.equal(second.created, false);
  assert.equal(second.record.createdBy, "agent");
  assert.equal(second.record.updatedBy, "manual");
  assert.equal(second.record.revision, 2);
  const fallback = await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "self", salience: 4 });
  assert.equal(fallback.record.updatedBy, "manual", "an update without a source keeps the previous source");
  assert.equal(fallback.record.revision, 3);
  const reloaded = createMemoryCore({ filePath: core.filePath, log: null });
  const persisted = await reloaded.listAffect({ owner: "persona:maid" });
  assert.equal(persisted[0].createdBy, "agent");
  assert.equal(persisted[0].updatedBy, "manual");
  assert.equal(persisted[0].revision, 3, "provenance survives a disk reload");
});


test("affect history records create/update/forget/clear/cascade and survives reload", async (t) => {
  const core = await makeCore(t);
  const memory = await core.remember({ text: "用户喜欢薄荷茶", kind: "preference" });
  const first = await core.markAffect({ owner: "persona:maid", targetId: memory.entry.id, salience: 3, source: "agent" });
  await core.markAffect({ owner: "persona:maid", targetId: memory.entry.id, salience: 4, source: "manual" });
  await core.forgetAffect(first.record.id, { source: "manual" });
  let history = await core.getAffectHistory({ limit: 50 });
  assert.deepEqual(history.slice(-3).map((event) => event.action), ["created", "updated", "forgotten"]);
  assert.equal(history[history.length - 3].source, "agent");
  assert.equal(history[history.length - 2].source, "manual");
  assert.equal(history[history.length - 2].revision, 2);
  assert.equal(history[history.length - 1].affectId, first.record.id);

  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p1", source: "host" });
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p2", source: "host" });
  await core.clearAffect({ owner: "persona:maid", source: "manual" });
  history = await core.getAffectHistory({ limit: 50 });
  const cleared = history[history.length - 1];
  assert.equal(cleared.action, "cleared");
  assert.equal(cleared.source, "manual");
  assert.equal(cleared.removed, 2);

  await core.markAffect({ owner: "persona:maid", targetId: memory.entry.id, salience: 3, source: "agent" });
  await core.forget(memory.entry.id);
  history = await core.getAffectHistory({ limit: 50 });
  assert.equal(history[history.length - 1].action, "cascade");
  assert.ok(history[history.length - 1].removed >= 1);

  const reloaded = createMemoryCore({ filePath: core.filePath, log: null });
  const persisted = await reloaded.getAffectHistory({ limit: 50 });
  assert.deepEqual(persisted.map((event) => event.action), history.map((event) => event.action));
});


test("per-owner affect quota allows updates, counts only active markers, and frees capacity on removal", async (t) => {
  const core = await makeCore(t, { maxAffectPerOwner: 2 });
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "old", expiresAt: Date.now() - 1 });
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p1", salience: 3 });
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p2", salience: 3 });
  await assert.rejects(() => core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p3", salience: 3 }), /affect limit reached for owner/);

  const updated = await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p1", salience: 5 });
  assert.equal(updated.created, false, "updating an existing record is allowed at the quota");
  assert.equal((await core.getAffectSummary()).limit, 2);

  const cleared = await core.clearAffect({ expiredOnly: true });
  assert.equal(cleared.removed, 1);
  assert.equal((await core.listAffect({ includeExpired: true })).some((record) => record.targetId === "old"), false);
  assert.equal((await core.getAffectSummary()).active, 2, "pruning an expired marker does not remove an active one");
  const removedOne = await core.clearAffect({ targetId: "p1" });
  assert.equal(removedOne.removed, 1);
  const third = await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p3", salience: 3 });
  assert.equal(third.created, true);
  assert.equal((await core.getAffectSummary()).active, 2);
});


test("affect storage is split into <store>-affect.json and legacy combined stores migrate", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-affect-split-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, "memories.json");
  const core = createMemoryCore({ filePath, log: null });
  const memory = await core.remember({ text: "用户喜欢薄荷茶", kind: "preference" });
  await core.markAffect({ owner: "persona:maid", targetId: memory.entry.id, salience: 4, tags: ["warm"], source: "manual" });
  const mainFile = JSON.parse(await fs.readFile(filePath, "utf8"));
  assert.equal(Object.hasOwn(mainFile, "affect"), false, "the main memory file no longer stores affect");
  assert.equal(Object.hasOwn(mainFile, "affectHistory"), false);
  assert.equal(path.basename(core.affectFilePath), "memories-affect.json");
  const affectFile = JSON.parse(await fs.readFile(core.affectFilePath, "utf8"));
  assert.equal(affectFile.affect.length, 1);
  assert.ok(affectFile.affectHistory.length >= 1);
  const reloaded = createMemoryCore({ filePath, log: null });
  assert.equal((await reloaded.listAffect({})).length, 1);
  assert.equal((await reloaded.getAffectHistory({ limit: 10 })).length, affectFile.affectHistory.length);

  const legacyPath = path.join(dir, "legacy.json");
  await fs.writeFile(legacyPath, JSON.stringify({
    version: 1,
    entries: [{ id: "mem_legacy", text: "旧记忆", kind: "fact", scope: "user", status: "active", createdAt: 1, updatedAt: 1 }],
    affect: [{ id: "aff_legacy", owner: "persona:maid", targetType: "memory", targetId: "mem_legacy", salience: 4, tags: ["warm"], createdAt: 1, updatedAt: 1 }],
    affectHistory: [{ id: "afl_legacy", at: 1, action: "created", source: "unknown" }],
  }));
  const migrated = createMemoryCore({ filePath: legacyPath, log: null });
  assert.equal((await migrated.listAffect({})).length, 1, "legacy combined affect is readable");
  assert.equal((await migrated.getAffectHistory({ limit: 10 })).length, 1);
  const legacyAfterRead = JSON.parse(await fs.readFile(legacyPath, "utf8"));
  assert.equal(Object.hasOwn(legacyAfterRead, "affect"), true, "a read does not rewrite the legacy store");
  await migrated.update("mem_legacy", { importance: 4 });
  const legacyMainAfter = JSON.parse(await fs.readFile(legacyPath, "utf8"));
  assert.equal(Object.hasOwn(legacyMainAfter, "affect"), false, "legacy main is rewritten without affect after migration");
  assert.equal(Object.hasOwn(legacyMainAfter, "affectHistory"), false);
  const legacyAffectAfter = JSON.parse(await fs.readFile(migrated.affectFilePath, "utf8"));
  assert.equal(legacyAffectAfter.affect.length, 1);
});

test("affect write rate limit, history cap, and clearAffectHistory work together", async (t) => {
  let clock = 1000000;
  const core = await makeCore(t, { maxAffectWritesPerMinute: 2, maxAffectHistory: 3, now: () => clock });
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p1", source: "agent" });
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p2", source: "agent" });
  await assert.rejects(() => core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p3", source: "agent" }), (error) => error.code === "AFFECT_RATE_LIMIT");
  clock += 60001;
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p3", source: "agent" });
  const history = await core.getAffectHistory({ limit: 50 });
  assert.equal(history.length, 3, "history is capped at the configured limit");
  assert.deepEqual(history.map((event) => event.action), ["created", "created", "created"]);
  const cleared = await core.clearAffectHistory();
  assert.equal(cleared.removed, 3);
  assert.equal(cleared.remaining, 0);
  assert.deepEqual(await core.getAffectHistory({ limit: 50 }), []);
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p4", source: "agent" });
  assert.equal((await core.getAffectHistory({ limit: 50 })).length, 1, "new writes still work after clearing history");
});
