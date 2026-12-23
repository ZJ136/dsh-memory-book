import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MEMORY_AGENT_TOOL_NAMES } from "../index.js";

const here = path.dirname(fileURLToPath(import.meta.url));

test("memory-agent preset template stays aligned with registered Memory Book tools", async () => {
  const dir = path.join(here, "..", "templates", "memory-agent-preset");
  const pkg = JSON.parse(await fs.readFile(path.join(dir, "package.json"), "utf8"));
  assert.equal(pkg.dsh.bundle.patch, "./cordis.patch.yml");
  assert.equal(pkg.type, "module");
  const patch = await fs.readFile(path.join(dir, "cordis.patch.yml"), "utf8");
  assert.match(patch, /id: memory-agent/);
  assert.match(patch, /@deepseek-ai\/dsh-agent-preset/);
  assert.match(patch, /@deepseek-ai\/dsh-tool-registry-native/);
  assert.match(patch, /memory_recall/);
  assert.match(patch, /memory_remember/);
  const allowBlock = patch.match(/allow:\n((?:\s+- [a-z_]+\n)+)/);
  assert.ok(allowBlock, "template should have an explicit native tool allow list");
  const allowed = [...allowBlock[1].matchAll(/- ([a-z_]+)/g)].map((match) => match[1]);
  const memoryAllowed = allowed.filter((name) => name.startsWith("memory_"));
  assert.ok(memoryAllowed.includes("memory_agent_context"));
  assert.ok(memoryAllowed.includes("memory_affect_get"));
  assert.ok(memoryAllowed.includes("memory_affect_mark"));
  for (const name of memoryAllowed) assert.ok(MEMORY_AGENT_TOOL_NAMES.includes(name), "template allows an unknown Memory Book tool: " + name);
  assert.ok(allowed.includes("web_search"));
  assert.ok(allowed.includes("web_fetch"));
  assert.equal(memoryAllowed.includes("memory_lifecycle"), false, "the template uses a least-privilege allow list");
  const readme = await fs.readFile(path.join(dir, "README.md"), "utf8");
  assert.match(readme, /AGENT_ONBOARDING\.md/);
});
