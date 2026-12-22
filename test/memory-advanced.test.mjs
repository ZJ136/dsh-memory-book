import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMemoryCore, redactSensitive, scanSensitive } from "../memory-core.js";
import { cosineSimilarity } from "../memory-hybrid.js";

async function makeCore(t, options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-advanced-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return createMemoryCore({ filePath: path.join(dir, "memories.json"), log: null, ...options });
}

test("sensitive tokens are redacted from remembered text, edits, episodes, sources, and legacy stores", async (t) => {
  const secret = "sk-" + "a".repeat(28);
  const token = "ghp_" + "b".repeat(28);
  const core = await makeCore(t);
  const remembered = await core.remember({
    text: "我的密钥是 " + secret + "，password=hunter2",
    source: { sessionId: "s1", quote: "Authorization: Bearer " + "c".repeat(24) + " token=" + token },
  });
  assert.equal(remembered.redacted, true);
  assert.equal(remembered.entry.text.includes(secret), false);
  assert.equal(remembered.entry.text.includes("hunter2"), false);
  assert.match(remembered.entry.text, /REDACTED/);
  assert.equal(JSON.stringify(remembered.entry).includes(secret), false);
  assert.equal(JSON.stringify(remembered.entry).includes("c".repeat(24)), false);
  assert.ok(scanSensitive("password=hunter2").includes("credential-assignment"));
  assert.equal(redactSensitive("password=hunter2").text, "password=[REDACTED]");

  const edited = await core.update(remembered.entry.id, { text: "token=abc12345" });
  assert.equal(edited.text.includes("abc12345"), false);
  const episode = await core.recordEpisode({ petId: "main", userText: "我的 token 是 " + secret, replyText: "好的", ts: 1234 });
  assert.equal(episode.redacted, true);
  assert.equal(episode.episode.userText.includes(secret), false);
  assert.equal(episode.episode.userText.includes("REDACTED"), true);

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-legacy-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "memories.json");
  await fs.writeFile(file, JSON.stringify({
    version: 1,
    entries: [{ id: "legacy", text: "旧密码是hunter2", kind: "note", scope: "user", status: "active", sources: [{ note: "password=hunter2" }], createdAt: 1, updatedAt: 1 }],
    episodes: [{ id: "ep_legacy", petId: "main", userText: "password=hunter2", replyText: "ok", ts: 1, createdAt: 1 }],
    exclusions: { sessions: [], pets: [] },
    trash: [],
  }), "utf8");
  const legacy = createMemoryCore({ filePath: file, log: null });
  const legacyEntries = await legacy.list({});
  assert.equal(legacyEntries[0].text.includes("hunter2"), false);
  assert.equal(JSON.stringify(legacyEntries[0].sources).includes("hunter2"), false);
  const legacyEpisodes = await legacy.listEpisodes({});
  assert.equal(legacyEpisodes[0].userText.includes("hunter2"), false);
});

test("conflict detection and a reviewed consolidation candidate retire originals reversibly after confirmation", async (t) => {
  const core = await makeCore(t);
  const like = await core.remember({ text: "我喜欢猫", kind: "preference" });
  const dislike = await core.remember({ text: "我不喜欢猫", kind: "preference" });
  const birthdayA = await core.remember({ text: "我的生日是1月1日", kind: "fact" });
  const birthdayB = await core.remember({ text: "我的生日是2月2日", kind: "fact" });
  const teaA = await core.remember({ text: "用户喜欢薄荷茶", kind: "preference" });
  const teaB = await core.remember({ text: "用户喜欢薄荷茶。", kind: "preference" });

  const conflicts = await core.detectConflicts({ limit: 20 });
  assert.ok(conflicts.scanned >= 6);
  const opposite = conflicts.proposals.find((proposal) => proposal.type === "opposite" && proposal.entryIds.includes(like.entry.id) && proposal.entryIds.includes(dislike.entry.id));
  assert.ok(opposite);
  assert.ok(conflicts.proposals.some((proposal) => proposal.type === "different_value" && proposal.entryIds.includes(birthdayA.entry.id) && proposal.entryIds.includes(birthdayB.entry.id)));
  assert.ok(conflicts.proposals.some((proposal) => proposal.type === "near_duplicate" && proposal.entryIds.includes(teaA.entry.id) && proposal.entryIds.includes(teaB.entry.id)));

  const created = await core.createConsolidationCandidate(opposite.entryIds, { text: "用户现在不喜欢猫" });
  assert.equal(created.created, true);
  assert.equal(created.entry.status, "candidate");
  assert.deepEqual(created.entry.consolidates, opposite.entryIds);
  assert.equal(created.entry.pinned, false);
  const confirmed = await core.update(created.entry.id, { status: "active" });
  assert.equal(confirmed.status, "active");
  const active = await core.list({ statuses: ["active"] });
  assert.ok(active.some((entry) => entry.id === created.entry.id));
  assert.equal(active.some((entry) => entry.id === like.entry.id || entry.id === dislike.entry.id), false);
  const trash = await core.listTrash({ limit: 20 });
  assert.ok(trash.some((record) => record.item.id === like.entry.id));
  assert.ok(trash.some((record) => record.item.id === dislike.entry.id));

  const restored = await core.restore(like.entry.id);
  assert.equal(restored.restored, true);
  assert.ok(await core.get(like.entry.id));
});

test("lifecycle maintenance purges expired trash and archives stale unpinned active memories", async (t) => {
  let current = 1_700_000_000_000;
  const day = 24 * 60 * 60 * 1000;
  const core = await makeCore(t, { now: () => current, staleAfterDays: 30 });
  const stale = await core.remember({ text: "旧偏好：喜欢淡茶" });
  const pinned = await core.remember({ text: "置顶旧事实", pinned: true });
  const candidate = await core.remember({ text: "旧候选", status: "candidate" });
  const doomed = await core.remember({ text: "会被清理的旧记忆" });
  await core.forget(doomed.entry.id);
  current += 31 * day;
  const fresh = await core.remember({ text: "新偏好：喜欢浓茶" });

  const result = await core.applyLifecycle({ archiveDays: 30 });
  assert.equal(result.purgedTrash, 1);
  assert.equal(result.archived, 1);
  assert.deepEqual(result.archivedIds, [stale.entry.id]);
  assert.equal((await core.listTrash({ limit: 20 })).length, 0);
  assert.equal((await core.get(stale.entry.id)).status, "archived");
  assert.equal((await core.get(pinned.entry.id)).status, "active");
  assert.equal((await core.get(candidate.entry.id)).status, "candidate");
  assert.equal((await core.get(fresh.entry.id)).status, "active");
  assert.equal((await core.stats()).archived, 1);
  assert.equal((await core.stats()).trash, 0);
});

test("hybrid recall combines lexical scores with optional vectors and falls back when embeddings are unavailable", async (t) => {
  const core = await makeCore(t);
  const cat = await core.remember({ text: "用户喜欢猫", kind: "preference" });
  const dog = await core.remember({ text: "用户喜欢狗", kind: "preference" });
  await core.remember({ text: "用户喜欢薄荷茶", kind: "preference" });
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);

  const embed = async (text) => text.includes("猫") ? [1, 0, 0] : (text.includes("狗") ? [0.8, 0.2, 0] : [0, 0, 1]);
  const hybrid = await core.recallHybrid({ query: "宠物", queryVector: [1, 0, 0], embed, limit: 3, minVectorSimilarity: 0.3 });
  assert.equal(hybrid.length, 2);
  assert.equal(hybrid[0].entry.id, cat.entry.id);
  assert.equal(hybrid[0].hybrid, true);
  assert.ok(hybrid[0].vectorScore > 0.99);
  assert.ok(hybrid[1].vectorScore > 0.7);
  assert.ok(hybrid[1].vectorScore < hybrid[0].vectorScore);
  assert.equal(hybrid.some((row) => row.entry.id === dog.entry.id), true);

  const fallback = await core.recallHybrid({ query: "薄荷茶", embed: async () => { throw new Error("embedder offline"); }, limit: 3 });
  assert.ok(fallback.some((row) => row.entry.text.includes("薄荷茶")));
  assert.equal(fallback.every((row) => row.hybrid === false), true);
  assert.equal(fallback[0].embeddingError, "embedder offline");
  assert.equal((await core.recallHybrid({ query: "猫", limit: 2 }))[0].entry.id, cat.entry.id);
});


test("helpful feedback modestly boosts explained recall and totals appear in stats without creating matches", async (t) => {
  const core = await makeCore(t);
  const a = await core.remember({ text: "用户喜欢薄荷茶", kind: "preference" });
  const b = await core.remember({ text: "用户喜欢薄荷茶。", kind: "preference" });
  const baseline = await core.recallDetailed({ query: "薄荷茶", limit: 5 });
  const target = baseline[baseline.length - 1];
  assert.ok(target);
  await core.recordFeedback(target.entry.id, "helpful");
  await core.recordFeedback(target.entry.id, "helpful");
  const after = await core.recallDetailed({ query: "薄荷茶", limit: 5 });
  const row = after.find((item) => item.entry.id === target.entry.id);
  assert.ok(row.score > target.score);
  assert.ok(row.reasons.includes("helpful feedback 2"));
  const stats = await core.stats();
  assert.equal(stats.feedbackHelpful, 2);
  assert.equal(stats.feedbackNotHelpful, 0);
  await core.recordFeedback(target.entry.id, "not_helpful");
  const updated = await core.get(target.entry.id);
  assert.equal(updated.feedback.helpful, 2);
  assert.equal(updated.feedback.notHelpful, 1);
  const none = await core.recallDetailed({ query: "完全无关", limit: 5 });
  assert.equal(none.some((item) => item.entry.id === target.entry.id), false);
  assert.ok((await core.recallDetailed({ query: "薄荷茶" })).some((item) => item.entry.id === a.entry.id || item.entry.id === b.entry.id));
  await assert.rejects(() => core.recordFeedback(a.entry.id, "bad"), /helpful or not_helpful/);
});
