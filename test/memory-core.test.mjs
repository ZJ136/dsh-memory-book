import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

import { createMemoryCore, extractCandidateMemories, extractExplicitMemory } from "../memory-core.js";
import { createPetMemoryProvider } from "../memory-provider.js";

async function makeCore(t, options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return createMemoryCore({ filePath: path.join(dir, "memories.json"), log: null, ...options });
}

test("remember, update, forget, search, and pinned recall", async (t) => {
  const core = await makeCore(t);
  const first = await core.remember({ text: "用户喜欢薄荷茶", kind: "preference", importance: 4, source: { sessionId: "s1", eventSeq: 3, quote: "我喜欢薄荷茶" } });
  assert.equal(first.created, true);
  assert.equal(first.entry.status, "active");
  assert.equal((await core.search({ query: "薄荷" })).length, 1);
  assert.equal((await core.search({ query: "薄荷茶" }))[0].id, first.entry.id);

  const duplicate = await core.remember({ text: " 用户喜欢薄荷茶 ", pinned: true, tags: ["drink"], source: { sessionId: "s2", eventSeq: 7 } });
  assert.equal(duplicate.created, false);
  assert.equal(duplicate.entry.sources.length, 2);
  assert.equal(duplicate.entry.pinned, true);
  assert.equal((await core.list({})).length, 1);

  const recalled = await core.recall({ query: "完全无关", limit: 5, includePinned: true });
  assert.equal(recalled[0].id, first.entry.id, "pinned memory is included even when the query does not match");

  const updated = await core.update(first.entry.id, { text: "用户现在喜欢低糖薄荷茶", importance: 5 });
  assert.equal(updated.text, "用户现在喜欢低糖薄荷茶");
  assert.equal((await core.get(first.entry.id)).importance, 5);

  const removed = await core.forget(first.entry.id);
  assert.equal(removed.id, first.entry.id);
  assert.equal(await core.get(first.entry.id), null);
  assert.equal((await core.list({})).length, 0);
});

test("candidate memories stay out of recall until confirmed", async (t) => {
  const core = await makeCore(t);
  const candidate = await core.remember({ text: "用户喜欢猫", kind: "preference", status: "candidate", source: { petId: "main", turnTs: 1000 } });
  assert.equal(candidate.entry.status, "candidate");
  assert.equal((await core.recall({ query: "猫" })).length, 0);
  await core.update(candidate.entry.id, { status: "active" });
  assert.equal((await core.recall({ query: "猫" })).some((entry) => entry.id === candidate.entry.id), true);
});

test("conservative extractors only make candidates for ambiguous preferences", () => {
  assert.equal(extractExplicitMemory("请记住：用户喜欢薄荷茶"), "用户喜欢薄荷茶");
  assert.equal(extractExplicitMemory("remember: the user likes mint tea"), "the user likes mint tea");
  assert.equal(extractExplicitMemory("今天天气不错"), null);
  assert.ok(extractCandidateMemories("我喜欢薄荷茶").some((item) => item.text.includes("薄荷茶")));
  assert.equal(extractCandidateMemories("我喜欢薄荷茶吗？").length, 0, "questions are not treated as preferences");
});

test("session exclusions hide sourced memories, skip new writes, and can be reverted", async (t) => {
  const core = await makeCore(t);
  const fromS1 = await core.remember({ text: "用户喜欢浅色主题", source: { sessionId: "s1" } });
  const fromS2 = await core.remember({ text: "用户住在海边", source: { sessionId: "s2" } });
  await core.setExclusion("session", "s1", true);
  assert.deepEqual(await core.getExclusions(), { sessions: ["s1"], pets: [] });

  assert.deepEqual((await core.list({})).map((entry) => entry.id), [fromS2.entry.id]);
  assert.equal((await core.recall({ query: "浅色主题" })).length, 0);
  assert.equal((await core.stats()).hiddenByExclusion, 1);
  assert.equal((await core.stats()).active, 1);

  const skipped = await core.remember({ text: "这条不应保存", source: { sessionId: "s1" } });
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.reason, "excluded_session");
  assert.equal((await core.list({})).length, 1);

  await core.setExclusion("session", "s1", false);
  assert.equal((await core.list({})).some((entry) => entry.id === fromS1.entry.id), true);
  assert.equal((await core.recall({ query: "浅色主题" })).some((entry) => entry.id === fromS1.entry.id), true);
});

test("a memory is hidden only when every source is excluded", async (t) => {
  const core = await makeCore(t);
  const first = await core.remember({ text: "用户喜欢乌龙茶", source: { sessionId: "allowed" } });
  await core.remember({ text: "用户喜欢乌龙茶", source: { sessionId: "private" } });
  await core.setExclusion("session", "private", true);
  assert.equal((await core.list({})).some((entry) => entry.id === first.entry.id), true, "another allowed source keeps the memory visible");
  await core.setExclusion("session", "allowed", true);
  assert.equal((await core.list({})).some((entry) => entry.id === first.entry.id), false);
});

test("excluded sessions persist across core instances", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "memories.json");
  const first = createMemoryCore({ filePath: file, log: null });
  await first.setExclusion("session", "s-private", true);
  await first.setExclusion("pet", "main", true);
  const second = createMemoryCore({ filePath: file, log: null });
  assert.deepEqual(await second.getExclusions(), { sessions: ["s-private"], pets: ["main"] });
});

test("pet exclusions hide episodes and pet-scoped memories and stop capture", async (t) => {
  const core = await makeCore(t);
  const provider = createPetMemoryProvider({ core });
  await provider.capture({ petId: "main", userText: "请记住：用户喜欢薄荷茶", replyText: "记住了", ts: 2000 });
  await provider.capture({ petId: "main", userText: "我喜欢猫", replyText: "猫猫可爱", ts: 3000 });
  assert.equal((await core.listEpisodes({ petId: "main" })).length, 2);
  assert.equal((await core.list({})).length, 2);
  assert.ok((await core.recall({ query: "薄荷茶" })).some((entry) => entry.text.includes("薄荷茶")));

  await core.setExclusion("pet", "main", true);
  assert.equal((await core.listEpisodes({})).length, 0);
  assert.equal((await core.list({})).length, 0);
  assert.equal((await core.stats()).hiddenByExclusion, 2);
  assert.equal((await core.stats()).hiddenEpisodes, 2);
  const before = await core.stats();
  await provider.capture({ petId: "main", userText: "请记住：这条不应保存", replyText: "好吧", ts: 4000 });
  const after = await core.stats();
  assert.equal(after.total, 0);
  assert.equal(after.hiddenByExclusion, 2);
  assert.equal(after.episodes, 0);
  assert.equal((await core.recordEpisode({ petId: "main", userText: "x", replyText: "y", ts: 5000 })).skipped, true);
  const skipped = await core.remember({ text: "不应保存的宠物记忆", scope: "pet:main", source: { petId: "main" } });
  assert.equal(skipped.skipped, true);
  assert.equal((await core.recall({ query: "薄荷茶" })).length, 0);

  await core.setExclusion("pet", "main", false);
  assert.equal((await core.listEpisodes({})).length, 2);
  assert.equal((await core.list({})).length, 2);
  assert.equal((await core.stats()).episodes, 2);
  assert.equal(before.episodes, 0);
});

test("episodes de-duplicate and can be forgotten individually", async (t) => {
  const core = await makeCore(t);
  const first = await core.recordEpisode({ petId: "main", userText: "我喜欢薄荷茶", replyText: "记住了", ts: 6000 });
  const again = await core.recordEpisode({ petId: "main", userText: "我喜欢薄荷茶", replyText: "记住了", ts: 6000 });
  assert.equal(first.created, true);
  assert.equal(again.created, false);
  assert.equal((await core.listEpisodes({})).length, 1);
  const removed = await core.forgetEpisode(first.episode.id);
  assert.equal(removed.id, first.episode.id);
  assert.equal((await core.listEpisodes({})).length, 0);
  assert.equal(await core.forgetEpisode(first.episode.id), null);
});

test("wildcard pet exclusion pauses every pet and can be resumed", async (t) => {
  const core = await makeCore(t);
  await core.recordEpisode({ petId: "main", userText: "你好", replyText: "你好呀", ts: 7000 });
  await core.recordEpisode({ petId: "buddy", userText: "你好", replyText: "嗨", ts: 7001 });
  await core.remember({ text: "宠物偏好甲", scope: "pet:main", source: { petId: "main" } });
  await core.remember({ text: "宠物偏好乙", scope: "pet:buddy", source: { petId: "buddy" } });

  await core.setExclusion("pet", "main", true);
  assert.deepEqual(await core.getExclusions(), { sessions: [], pets: ["main"] });
  await core.setExclusion("pet", "*", true);
  assert.deepEqual(await core.getExclusions(), { sessions: [], pets: ["*"] });
  assert.equal((await core.listEpisodes({})).length, 0);
  assert.equal((await core.list({})).length, 0);
  assert.equal((await core.stats()).hiddenEpisodes, 2);
  assert.equal((await core.stats()).hiddenByExclusion, 2);
  assert.equal((await core.recordEpisode({ petId: "buddy", userText: "x", replyText: "y", ts: 7002 })).skipped, true);
  assert.equal((await core.remember({ text: "不应保存", scope: "pet:buddy" })).skipped, true);

  await core.setExclusion("pet", "*", false);
  assert.deepEqual(await core.getExclusions(), { sessions: [], pets: [] });
  assert.equal((await core.listEpisodes({})).length, 2);
  assert.equal((await core.list({})).length, 2);
  assert.equal((await core.stats()).hiddenByExclusion, 0);
});


test("forgetting is reversible through trash for entries and episodes", async (t) => {
  const core = await makeCore(t);
  const entry = await core.remember({ text: "可恢复的记忆" });
  await core.forget(entry.entry.id);
  assert.equal((await core.list({})).length, 0);
  const trash = await core.listTrash({});
  assert.equal(trash.length, 1);
  assert.equal(trash[0].kind, "entry");
  assert.equal((await core.stats()).trash, 1);
  const restored = await core.restore(entry.entry.id);
  assert.equal(restored.restored, true);
  assert.equal((await core.list({})).length, 1);

  const ep = await core.recordEpisode({ petId: "main", userText: "x", replyText: "y", ts: 100 });
  await core.forgetEpisode(ep.episode.id);
  assert.equal((await core.listTrash({})).some((item) => item.kind === "episode"), true);
  const restoredEpisode = await core.restore(ep.episode.id);
  assert.equal(restoredEpisode.kind, "episode");
  assert.equal((await core.listEpisodes({})).length, 1);

  await core.forget(entry.entry.id);
  await core.purgeTrash({ all: true });
  assert.equal((await core.listTrash({})).length, 0);
});

test("restore merges a duplicate into the existing active memory", async (t) => {
  const core = await makeCore(t);
  const first = await core.remember({ text: "重复的记忆", tags: ["a"] });
  await core.forget(first.entry.id);
  const second = await core.remember({ text: "重复的记忆", tags: ["b"] });
  const result = await core.restore(first.entry.id);
  assert.equal(result.merged, true);
  assert.equal(result.item.id, second.entry.id);
  assert.deepEqual(result.item.tags.sort(), ["a", "b"]);
  assert.equal((await core.list({})).length, 1);
});

test("expired trash is reported and can be purged selectively", async (t) => {
  let clock = 1_000_000;
  const core = await makeCore(t, { now: () => clock, trashRetentionDays: 1 });
  const entry = await core.remember({ text: "过期测试" });
  await core.forget(entry.entry.id);
  clock += 86_400_001;
  const trash = await core.listTrash({});
  assert.equal(trash[0].expired, true);
  assert.equal((await core.stats()).trashExpired, 1);
  const purged = await core.purgeTrash({ expiredOnly: true });
  assert.equal(purged.removed, 1);
  assert.equal((await core.listTrash({})).length, 0);
});

test("candidates can be reviewed in bulk", async (t) => {
  const core = await makeCore(t);
  await core.remember({ text: "候选甲", status: "candidate" });
  await core.remember({ text: "候选乙", status: "candidate" });
  const confirmed = await core.bulkReviewCandidates("confirm");
  assert.equal(confirmed.count, 2);
  assert.equal((await core.list({})).filter((entry) => entry.status === "active").length, 2);
  await core.remember({ text: "候选丙", status: "candidate" });
  const ignored = await core.bulkReviewCandidates("ignore");
  assert.equal(ignored.count, 1);
  assert.equal((await core.list({})).length, 2);
  assert.equal((await core.listTrash({})).length, 1);
});

test("export/import round-trips data and merge is idempotent", async (t) => {
  const source = await makeCore(t);
  const remembered = await source.remember({ text: "可迁移记忆", source: { sessionId: "s-source" } });
  await source.recordEpisode({ petId: "main", userText: "你好", replyText: "你好呀", ts: 8000 });
  await source.setExclusion("session", "s-private", true);
  const payload = await source.exportData({ includeTrash: false });
  assert.equal(payload.format, "memory-book-export");
  assert.equal(payload.entries.length, 1);
  assert.equal(payload.episodes.length, 1);

  const target = await makeCore(t);
  await target.remember({ text: "本地记忆" });
  const merged = await target.importData(payload, { mode: "merge" });
  assert.equal(merged.entries.added, 1);
  assert.equal(merged.episodes.added, 1);
  assert.ok(merged.snapshotPath);
  await fs.stat(merged.snapshotPath);
  assert.deepEqual(await target.getExclusions(), { sessions: ["s-private"], pets: [] });
  const again = await target.importData(payload, { mode: "merge", snapshot: false });
  assert.equal(again.entries.skipped, 1);
  assert.equal(again.episodes.skipped, 1);
  assert.equal((await target.list({})).length, 2);

  await target.importData(payload, { mode: "replace" });
  assert.equal((await target.list({})).length, 1);
  assert.equal((await target.list({})).some((entry) => entry.id === remembered.entry.id), true);
  assert.equal((await target.listEpisodes({})).length, 1);
});

test("recallDetailed explains matches and pinned fallbacks", async (t) => {
  const core = await makeCore(t);
  const pinned = await core.remember({ text: "用户住在海边", pinned: true, importance: 5 });
  const matched = await core.remember({ text: "用户喜欢薄荷茶", importance: 4 });
  const details = await core.recallDetailed({ query: "薄荷", limit: 5, includePinned: true });
  const match = details.find((item) => item.entry.id === matched.entry.id);
  assert.ok(match.score > 0);
  assert.ok(match.reasons.some((reason) => reason.startsWith("matched:")));
  const pinnedItem = details.find((item) => item.entry.id === pinned.entry.id);
  assert.ok(pinnedItem);
  assert.ok(pinnedItem.reasons.includes("pinned"));
});


test("pet provider recall respects memory, episode, and character budgets", async (t) => {
  const core = await makeCore(t);
  await core.remember({ text: "用户喜欢薄荷茶", importance: 4 });
  await core.remember({ text: "用户喜欢猫", importance: 4 });
  await core.recordEpisode({ petId: "main", userText: "我喜欢薄荷茶和猫", replyText: "记住了，薄荷茶和猫。", ts: 9000 });
  const provider = createPetMemoryProvider({ core, recallBudget: { memoryLimit: 1, episodeLimit: 0, maxChars: 240 } });
  const prepared = { system: "S", history: [], userText: "薄荷茶和猫" };
  const result = await provider.recall({ petId: "main", userText: "薄荷茶和猫", prepared }, new AbortController().signal);
  assert.ok(result.userText.includes("以下是从长期记忆中检索到的相关信息"));
  assert.equal((result.userText.match(/^- \[/gm) || []).length, 1);
  assert.equal(result.userText.includes("[相关宠物对话片段]"), false);
  assert.ok(result.userText.length < 500);
  assert.ok(result.userText.endsWith(prepared.userText));
});


test("cross-process lock prevents lost updates between two core instances", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-lock-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, "memories.json");
  const a = createMemoryCore({ filePath, log: null });
  const b = createMemoryCore({ filePath, log: null });

  await a.list({});
  await b.remember({ text: "先由乙写入" });
  assert.equal((await a.list({})).length, 1, "a read refreshes state changed by another core instance");

  const writes = [];
  for (let i = 0; i < 6; i += 1) {
    writes.push(a.remember({ text: "并发写入甲 " + i, kind: "note" }));
    writes.push(b.remember({ text: "并发写入乙 " + i, kind: "note" }));
  }
  await Promise.all(writes);
  assert.equal((await a.list({ limit: 100 })).length, 13, "no concurrent write is lost");

  const affectWrites = [];
  for (let i = 0; i < 4; i += 1) {
    affectWrites.push(a.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "a" + i, source: "agent" }));
    affectWrites.push(b.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "b" + i, source: "agent" }));
  }
  await Promise.all(affectWrites);
  assert.equal((await a.listAffect({})).length, 8, "affect writes from both instances are preserved");
});

test("store lock times out on a fresh lock and recovers from a stale one", async (t) => {
  const core = await makeCore(t, { lockTimeoutMs: 80, lockStaleMs: 60000 });
  const lockPath = core.filePath + ".lock";

  await fs.writeFile(lockPath, JSON.stringify({ token: "held-by-someone" }));
  await assert.rejects(() => core.remember({ text: "不应写入" }), (error) => error.code === "STORE_BUSY");
  assert.equal((await core.list({})).length, 0, "a timed-out write leaves no partial entry");
  await fs.unlink(lockPath);

  const old = new Date(Date.now() - 120000);
  await fs.writeFile(lockPath, JSON.stringify({ token: "stale-holder" }));
  await fs.utimes(lockPath, old, old);
  await core.remember({ text: "锁失效后写入" });
  assert.equal((await core.list({})).length, 1);
  await assert.rejects(() => fs.stat(lockPath), (error) => error.code === "ENOENT", "the lock file is released after the write");
});

test("pre-migration snapshot keeps the legacy state before the first write changes it", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-pre-migration-snapshot-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, "memories.json");
  await fs.writeFile(filePath, JSON.stringify({
    version: 1,
    entries: [{ id: "mem_legacy", text: "旧记忆", kind: "fact", scope: "user", status: "active", createdAt: 1, updatedAt: 1 }],
    affect: [{ id: "aff_legacy", owner: "persona:maid", targetType: "memory", targetId: "mem_legacy", salience: 4, tags: ["warm"], createdAt: 1, updatedAt: 1 }],
    affectHistory: [{ id: "afl_legacy", at: 1, action: "created", source: "unknown" }],
  }));
  const core = createMemoryCore({ filePath, log: null });
  assert.equal((await core.listAffect({})).length, 1, "a read loads the legacy affect data");
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p-new", source: "agent" });
  const snapshotDir = path.join(dir, "memories-snapshots");
  const names = (await fs.readdir(snapshotDir)).filter((name) => name.includes("pre-migration"));
  assert.equal(names.length, 1);
  const snapshot = JSON.parse(await fs.readFile(path.join(snapshotDir, names[0]), "utf8"));
  assert.equal(snapshot.affect.length, 1, "the snapshot is taken before the first write's new marker");
  assert.equal(snapshot.affect[0].id, "aff_legacy");
  assert.equal(snapshot.affectHistory.length, 1);
  assert.equal((await core.listAffect({})).length, 2, "the migrated store contains both markers");
  assert.equal(Object.hasOwn(JSON.parse(await fs.readFile(filePath, "utf8")), "affect"), false);
});

test("legacy migration and destructive affect clears write pre-change recovery snapshots", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-snapshot-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, "memories.json");
  await fs.writeFile(filePath, JSON.stringify({
    version: 1,
    entries: [{ id: "mem_legacy", text: "旧记忆", kind: "fact", scope: "user", status: "active", createdAt: 1, updatedAt: 1 }],
    affect: [{ id: "aff_legacy", owner: "persona:maid", targetType: "memory", targetId: "mem_legacy", salience: 4, tags: ["warm"], createdAt: 1, updatedAt: 1 }],
    affectHistory: [{ id: "afl_legacy", at: 1, action: "created", source: "unknown" }],
  }));
  const core = createMemoryCore({ filePath, log: null });
  assert.equal((await core.listAffect({})).length, 1);
  const snapshotDir = path.join(dir, "memories-snapshots");
  await assert.rejects(() => fs.stat(snapshotDir), (error) => error.code === "ENOENT", "a read does not rewrite or snapshot the legacy store");
  await core.update("mem_legacy", { importance: 4 });

  const names = (await fs.readdir(snapshotDir)).filter((name) => name.endsWith(".json"));
  const migrationName = names.find((name) => name.includes("pre-migration"));
  assert.ok(migrationName, "a pre-migration snapshot is written before rewriting the legacy store");
  const migration = JSON.parse(await fs.readFile(path.join(snapshotDir, migrationName), "utf8"));
  assert.equal(migration.affect.length, 1);
  assert.equal(migration.affectHistory.length, 1);

  const historyCleared = await core.clearAffectHistory();
  assert.equal(historyCleared.removed, 1);
  assert.ok(historyCleared.snapshotPath);
  const beforeHistoryClear = JSON.parse(await fs.readFile(historyCleared.snapshotPath, "utf8"));
  assert.equal(beforeHistoryClear.affectHistory.length, 1, "the snapshot keeps the history that the clear removes");

  const marked = await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p-new", source: "agent" });
  const affectCleared = await core.clearAffect({ owner: "persona:maid" });
  assert.ok(affectCleared.removed >= 1);
  assert.ok(affectCleared.snapshotPath);
  const beforeAffectClear = JSON.parse(await fs.readFile(affectCleared.snapshotPath, "utf8"));
  assert.ok(beforeAffectClear.affect.some((record) => record.id === marked.record.id));

  const laterClear = await core.clearAffectHistory();
  assert.equal(laterClear.removed, 2, "the created and cleared events were recorded after the first clear");
  assert.ok(laterClear.snapshotPath);
  const unaffectedClear = await core.clearAffectHistory();
  assert.equal(unaffectedClear.removed, 0);
  assert.equal("snapshotPath" in unaffectedClear, false, "a no-op clear does not create a snapshot");
});

test("a corrupt affect file is backed up without losing memories and can be rewritten", async (t) => {
  const core = await makeCore(t);
  await core.remember({ text: "保留的记忆" });
  await core.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "p", source: "agent" });
  await fs.writeFile(core.affectFilePath, "{broken", "utf8");

  const reloaded = createMemoryCore({ filePath: core.filePath, log: null });
  assert.equal((await reloaded.list({})).length, 1);
  assert.deepEqual(await reloaded.listAffect({}), []);
  const files = await fs.readdir(path.dirname(core.filePath));
  assert.ok(files.some((name) => name.startsWith("memories-affect.json.corrupt-")));

  await reloaded.markAffect({ owner: "persona:maid", targetType: "persona", targetId: "again", source: "agent" });
  assert.equal((await reloaded.listAffect({})).length, 1);
});

test("search text cache is invalidated when memory text or tags change", async (t) => {
  const core = await makeCore(t);
  const created = await core.remember({ text: "用户喜欢薄荷", tags: ["winter"] });
  assert.equal((await core.list({ query: "薄荷" })).length, 1);
  await core.update(created.entry.id, { text: "用户养了一只猫", tags: ["summer"] });
  assert.equal((await core.list({ query: "薄荷" })).length, 0);
  assert.equal((await core.list({ query: "winter" })).length, 0);
  assert.equal((await core.list({ query: "猫" })).length, 1);
  assert.equal((await core.list({ query: "summer" })).length, 1);
  const details = await core.recallDetailed({ query: "猫", limit: 5 });
  assert.equal(details.length, 1);
  assert.ok(details[0].reasons.includes("exact phrase"));
});

test("companion-managed turns keep their pet episode without a second semantic extraction", async (t) => {
  const core = await makeCore(t);
  const provider = createPetMemoryProvider({ core });
  const ts = 1_798_000_000_000;
  await provider.capture({ petId: "main", userText: "我喜欢窗边的薄荷", replyText: "记住啦。", ts, companionManagedMemory: true });
  await provider.capture({ petId: "main", userText: "请记住：用户喜欢窗边的薄荷", replyText: "记住了。", ts: ts + 1, companionManagedMemory: true });
  assert.equal((await core.listEpisodes({ petId: "main" })).length, 2, "transcript episodes are still stored");
  assert.equal((await core.list({})).length, 0, "the companion-owned memory path is not duplicated by heuristic extraction");
  await provider.capture({ petId: "main", userText: "我喜欢薄荷茶", replyText: "好呀。", ts: ts + 2 });
  const entries = await core.list({});
  assert.equal(entries.length, 1, "native pet turns keep their existing extraction behavior");
  assert.equal(entries[0].scope, "pet:main");
  assert.equal(entries[0].status, "candidate");
  assert.equal((await core.listEpisodes({ petId: "main" })).length, 3);
});
