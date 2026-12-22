import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMemoryCore } from "../memory-core.js";
import { createPetMemoryProvider, DEFAULT_RECALL_BUDGET } from "../memory-provider.js";
import { ownerForPet } from "../memory-affect.js";

async function makeCore(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-pet-affect-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return createMemoryCore({ filePath: path.join(dir, "memories.json"), log: null });
}

test("ownerForPet reserves pet:<id> and rejects unsafe pet ids", () => {
  assert.equal(ownerForPet("main"), "pet:main");
  assert.equal(ownerForPet("  Adobe-123  "), "pet:Adobe-123");
  assert.equal(ownerForPet(""), null);
  assert.equal(ownerForPet("bad id"), null);
  assert.equal(DEFAULT_RECALL_BUDGET.affectLimit, 0, "pet affect is off by default");
});

test("pet recall adds its own affect context only when opted in and only for recalled memories", async (t) => {
  const core = await makeCore(t);
  const tea = await core.remember({ text: "用户喜欢薄荷茶", importance: 4 });
  await core.remember({ text: "用户喜欢猫", importance: 4 });
  await core.markAffect({ owner: "pet:main", targetType: "memory", targetId: tea.entry.id, salience: 5, tags: ["warm", "important-to-me"], note: "和主人喝茶很开心" });
  await core.markAffect({ owner: "pet:other", targetType: "memory", targetId: tea.entry.id, salience: 5, tags: ["other-tag"] });
  const cat = (await core.list({})).find((entry) => entry.text.includes("猫"));
  await core.markAffect({ owner: "pet:main", targetType: "memory", targetId: cat.id, salience: 5, tags: ["cats-only"] });
  const statsBefore = await core.stats();
  const entriesBefore = await core.list({});

  const prepared = { system: "S", history: [], userText: "薄荷茶" };
  const off = createPetMemoryProvider({ core });
  const offResult = await off.recall({ petId: "main", userText: "薄荷茶", prepared }, new AbortController().signal);
  assert.ok(offResult.userText.includes("[长期记忆]"));
  assert.equal(offResult.userText.includes("情感标记"), false);
  assert.equal(offResult.userText.includes("warm"), false);

  const on = createPetMemoryProvider({ core, recallBudget: { memoryLimit: 1, episodeLimit: 0, maxChars: 240, affectLimit: 2, maxAffectChars: 500 } });
  const onResult = await on.recall({ petId: "main", userText: "薄荷茶", prepared }, new AbortController().signal);
  assert.ok(onResult.userText.includes("以下是你自己对已经回忆起的某些记忆的情感标记"));
  assert.ok(onResult.userText.includes("你的重视度 5/5"));
  assert.ok(onResult.userText.includes("标签：warm、important-to-me"));
  assert.ok(onResult.userText.includes("备注：和主人喝茶很开心"));
  assert.equal(onResult.userText.includes("other-tag"), false, "another pet's affect is never read");
  assert.equal(onResult.userText.includes("cats-only"), false, "affect for a memory not recalled this turn is not injected");
  assert.ok(onResult.userText.endsWith(prepared.userText));
  assert.equal(onResult.userText.split("\n\n")[0], offResult.userText.split("\n\n")[0], "the factual evidence block is unchanged by affect");
  assert.ok(onResult.userText.split("\n\n")[1].length <= 500);
  assert.ok(onResult.userText.indexOf("情感标记") > onResult.userText.indexOf("[长期记忆]"), "affect is a separate block after factual evidence");

  const statsAfter = await core.stats();
  assert.equal(statsAfter.active, statsBefore.active);
  assert.deepEqual(await core.list({}), entriesBefore, "reading affect changes neither memories nor stats");
});

test("paused pets are not injected and cannot write new affect markers", async (t) => {
  const core = await makeCore(t);
  const tea = await core.remember({ text: "用户喜欢薄荷茶", importance: 4 });
  const first = await core.markAffect({ owner: "pet:main", targetType: "memory", targetId: tea.entry.id, salience: 5, tags: ["warm"] });
  const provider = createPetMemoryProvider({ core, recallBudget: { memoryLimit: 2, episodeLimit: 0, affectLimit: 2, maxAffectChars: 500 } });
  const prepared = { system: "S", history: [], userText: "薄荷茶" };

  await core.setExclusion("pet", "main", true);
  const paused = await provider.recall({ petId: "main", userText: "薄荷茶", prepared }, new AbortController().signal);
  assert.ok(paused.userText.includes("[长期记忆]"));
  assert.equal(paused.userText.includes("情感标记"), false);
  await assert.rejects(() => core.markAffect({ owner: "pet:main", targetType: "memory", targetId: tea.entry.id, salience: 4, tags: ["new-tag"] }), /paused/);
  assert.equal((await core.listAffect({ owner: "pet:main" }))[0].tags.includes("new-tag"), false);
  assert.equal((await core.listAffect({ owner: "pet:main" }))[0].id, first.record.id, "the existing marker is preserved while paused");

  await core.setExclusion("pet", "main", false);
  const resumed = await provider.recall({ petId: "main", userText: "薄荷茶", prepared }, new AbortController().signal);
  assert.ok(resumed.userText.includes("标签：warm"));

  await core.setExclusion("pet", "*", true);
  await assert.rejects(() => core.markAffect({ owner: "pet:main", targetType: "memory", targetId: tea.entry.id, salience: 4 }), /paused/);
  const wildcardPaused = await provider.recall({ petId: "main", userText: "薄荷茶", prepared }, new AbortController().signal);
  assert.equal(wildcardPaused.userText.includes("情感标记"), false);
});
