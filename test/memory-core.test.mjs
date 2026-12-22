import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

import { createMemoryCore, extractCandidateMemories, extractExplicitMemory } from "../memory-core.js";
import { createPetMemoryProvider } from "../memory-provider.js";

async function makeCore(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return createMemoryCore({ filePath: path.join(dir, "memories.json"), log: null });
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
