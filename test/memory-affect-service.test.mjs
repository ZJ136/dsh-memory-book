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
