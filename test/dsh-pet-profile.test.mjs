import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseJsonc, readDshPetProfiles, resolveDshPetDataDir } from "../dsh-pet-profile.js";

test("JSONC parser removes comments/trailing commas outside strings", () => {
  const parsed = parseJsonc("\uFEFF{\n  // line comment\n  \"url\": \"https://example.com/a//b/*c*/\",\n  \"items\": [1, 2,],\n  /* block comment */\n  \"nested\": { \"ok\": true, },\n}\n");
  assert.deepEqual(parsed, { url: "https://example.com/a//b/*c*/", items: [1, 2], nested: { ok: true } });
});

test("resolveDshPetDataDir prefers override, then DSH_PET_DATA_DIR, then DSH_HOME", () => {
  assert.equal(resolveDshPetDataDir({ dataDir: "D:/override", env: { DSH_PET_DATA_DIR: "D:/env" } }), "D:/override");
  assert.equal(resolveDshPetDataDir({ env: { DSH_PET_DATA_DIR: "D:/env", DSH_HOME: "D:/home" } }), "D:/env");
  assert.equal(resolveDshPetDataDir({ env: { DSH_HOME: "D:/home" }, homedir: "D:/user" }), path.join("D:/home", "dsh-pet"));
});

test("readDshPetProfiles mirrors instance/entry persona fallback and includes pet packs", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-pet-profile-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, "pet"), { recursive: true });
  await fs.writeFile(path.join(dir, "main-config.jsonc"), [
    "{",
    "  // entry persona fallback",
    "  \"whisperPrompt\": \"条目人设\",",
    "  \"pets\": [",
    "    { \"id\": \"main\", \"name\": \"小鲸\", \"whisperPrompt\": \"实例人设 https://example.com // 保留\", },",
    "    { \"id\": \"second\", \"name\": \"二号\", \"whisperPrompt\": \"   \", },",
    "    { \"id\": \"unsafe id\", \"name\": \"bad\" },",
    "  ],",
    "}",
  ].join("\n"));
  await fs.writeFile(path.join(dir, "pet", "blue-config.jsonc"), "{ \"whisperPrompt\": \"蓝色人格\", \"pets\": [{ \"id\": \"blue\", \"name\": \"小蓝\" }] }");
  await fs.writeFile(path.join(dir, "pet", "broken-config.jsonc"), "{ broken");

  const result = await readDshPetProfiles({ dataDir: dir });
  assert.equal(result.available, true);
  assert.equal(result.profiles.length, 3);
  const byId = Object.fromEntries(result.profiles.map((profile) => [profile.id, profile]));
  assert.deepEqual(byId.main, { id: "main", owner: "pet:main", name: "小鲸", entry: "main", persona: "实例人设 https://example.com // 保留", personaSource: "instance" });
  assert.equal(byId.second.persona, "条目人设");
  assert.equal(byId.second.personaSource, "entry");
  assert.equal(byId.blue.name, "小蓝");
  assert.equal(byId.blue.owner, "pet:blue");
  assert.equal(byId.blue.entry, "blue");
  assert.equal(byId.blue.persona, "蓝色人格");
  assert.equal(byId.blue.personaSource, "entry");
  assert.equal(byId["unsafe id"], undefined);
  assert.ok(result.warnings.some((warning) => warning.includes("broken-config.jsonc")));
});

test("readDshPetProfiles is safe when dsh-pet data is absent", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-pet-profile-missing-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const result = await readDshPetProfiles({ dataDir: dir });
  assert.equal(result.available, false);
  assert.deepEqual(result.profiles, []);
});
