import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { apply } from "../index.js";

async function makeHost(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-host-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const storeFile = path.join(dir, "memories.json");
  const tools = new Map();
  let routeHandler = null;
  let core = null;
  const ctx = {
    logger: null,
    provide(name, value) { if (name === "memoryBook") core = value; },
    effect(fn) { return fn(); },
    inject() {},
    tools: { register(definition) { tools.set(definition.name, definition); } },
    webServer: { register(definition) { routeHandler = definition.handler; } },
  };
  apply(ctx, { storeFile, trashRetentionDays: 30 });
  async function route(body) {
    const text = JSON.stringify(body);
    const req = {
      method: "POST",
      url: "/dsh-memory-book/memory",
      async *[Symbol.asyncIterator]() { yield Buffer.from(text); },
    };
    return await new Promise((resolve, reject) => {
      const res = {
        statusCode: 200,
        writableEnded: false,
        setHeader() {},
        end(output) {
          this.writableEnded = true;
          try { resolve({ status: this.statusCode, body: JSON.parse(output) }); } catch (error) { reject(error); }
        },
      };
      routeHandler(req, res).catch(reject);
    });
  }
  return { core, tools, route, dir, storeFile };
}

test("host tools and memory route support reversible forget, explained recall, bulk review, and export/import", async (t) => {
  const host = await makeHost(t);
  const exec = { agent: { session: { id: "session-host-test" } } };
  const remember = host.tools.get("memory_remember");
  const recall = host.tools.get("memory_recall");
  const forget = host.tools.get("memory_forget");
  const restore = host.tools.get("memory_restore");
  assert.ok(remember && recall && forget && restore);

  const saved = await remember.execute({ text: "Host 测试记忆：用户喜欢薄荷茶", kind: "preference", importance: 4 }, exec);
  const id = /(mem_[0-9a-f-]+)/.exec(saved)[1];
  const recalled = await recall.execute({ query: "薄荷茶", limit: 5 });
  assert.match(recalled, /recall: score=/);
  assert.match(recalled, /Host 测试记忆/);

  const forgotten = await forget.execute({ id });
  assert.match(forgotten, /Moved long-term memory/);
  assert.equal((await host.core.get(id)), null);
  const restored = await restore.execute({ id });
  assert.match(restored, /Restored long-term memory/);
  assert.ok(await host.core.get(id));

  await host.core.remember({ text: "Host 候选甲", status: "candidate" });
  await host.core.remember({ text: "Host 候选乙", status: "candidate" });
  let response = await host.route({ action: "bulkCandidates", decision: "confirm" });
  assert.equal(response.status, 200);
  assert.equal(response.body.changed, 2);
  assert.equal(response.body.entries.filter((entry) => entry.status === "active" && entry.text.startsWith("Host 候选")).length, 2);

  const candidate = await host.core.remember({ text: "Host 候选丙", status: "candidate" });
  response = await host.route({ action: "bulkCandidates", decision: "ignore" });
  assert.equal(response.body.changed, 1);
  assert.equal(response.body.stats.trash, 1);
  assert.equal(response.body.trash.some((record) => record.item.id === candidate.entry.id), true);

  response = await host.route({ action: "restore", id: candidate.entry.id });
  assert.equal(response.body.restoredResult.restored, true);
  assert.equal(response.body.stats.trash, 0);
  assert.equal(response.body.entries.some((entry) => entry.id === candidate.entry.id && entry.status === "candidate"), true);

  await host.core.forget(id);
  response = await host.route({ action: "purgeTrash", all: true });
  assert.equal(response.body.removed, 1);
  assert.equal(response.body.stats.trash, 0);

  const exported = await host.route({ action: "export", includeTrash: true });
  assert.equal(exported.body.format, "memory-book-export");
  assert.ok(exported.body.entries.length >= 1);
  response = await host.route({ action: "import", mode: "merge", data: exported.body });
  assert.equal(response.status, 200);
  assert.ok(response.body.importResult.snapshotPath);
  await fs.stat(response.body.importResult.snapshotPath);
  assert.equal(response.body.entries.length, exported.body.entries.length);

  response = await host.route({ action: "snapshot", label: "host-test" });
  assert.ok(response.body.snapshot.path);
  await fs.stat(response.body.snapshot.path);
});
