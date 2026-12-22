import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { searchWorkspaceFiles, replayTimelineTrees, searchTimelineTrees } from "../memory-sources.js";

test("workspace adapter searches bounded text files and skips hidden, generated, binary, and oversized entries", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-workspace-test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, "notes"), { recursive: true });
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.mkdir(path.join(root, "node_modules", "pkg"), { recursive: true });
  await fs.mkdir(path.join(root, ".hidden"), { recursive: true });
  await fs.writeFile(path.join(root, "notes", "alpha.md"), "# Alpha\nMemory Book uses local files.\nSecond line", "utf8");
  await fs.writeFile(path.join(root, "src", "beta.js"), "export const memory = 'book';", "utf8");
  await fs.writeFile(path.join(root, "node_modules", "pkg", "ignored.md"), "Memory Book generated dependency", "utf8");
  await fs.writeFile(path.join(root, ".hidden", "ignored.md"), "Memory Book hidden file", "utf8");
  await fs.writeFile(path.join(root, "binary.txt"), "Memory Book\0binary", "utf8");
  await fs.writeFile(path.join(root, "huge.txt"), "Memory Book " + "x".repeat(300000), "utf8");
  await fs.writeFile(path.join(root, "image.png"), "Memory Book", "utf8");

  const result = await searchWorkspaceFiles(root, "Memory Book", { limit: 8 });
  assert.ok(result.items.length >= 2);
  assert.equal(result.items[0].title, "notes/alpha.md");
  assert.equal(result.items[0].meta.line, 2);
  assert.match(result.items[0].snippet, /Memory Book/);
  assert.ok(result.items.some((item) => item.title === "src/beta.js"));
  assert.equal(result.items.some((item) => /node_modules|\.hidden|binary|huge|image/.test(item.title)), false);
  assert.equal(result.totalMatches, 2);
  assert.equal(result.truncated, false);
  assert.equal((await searchWorkspaceFiles(root, "Memory Book", { limit: 1 })).items.length, 1);
  assert.deepEqual((await searchWorkspaceFiles(root, "hidden")).items, []);
});

test("Timeline adapter replays tree updates/removes/imports and searches task titles, notes, and details", () => {
  const events = [
    { type: "plugin:timeline/tree", seq: 1, time: 100, data: { tree: { id: "t1", title: "Memory plan", description: "Initial plan", createdAt: 100, tasks: [{ id: "a", title: "Read store", description: "Inspect memory entries", note: "", details: "", status: "pending", updatedAt: 100 }] } } },
    { type: "plugin:timeline/tree", seq: 2, time: 200, data: { tree: { id: "t1", title: "Memory plan v2", description: "Explain recall", createdAt: 100, tasks: [{ id: "a", title: "Read store", description: "Inspect memory entries", note: "done", details: "Add explainable recall reasons", status: "completed", updatedAt: 200 }] } } },
    { type: "plugin:timeline/remove", seq: 3, time: 250, data: { treeId: "t2" } },
    { type: "plugin:timeline/import", seq: 4, time: 300, data: { prepared: true, callId: "c1", tree: { id: "t3", title: "Imported plan", description: "From checkpoint", createdAt: 300, tasks: [{ id: "b", title: "Imported task", description: "Review 可解释 recall", note: "", details: "", status: "pending", updatedAt: 300 }] } } },
    { type: "plugin:timeline/import-ready", seq: 5, time: 310, data: { callId: "c1" } },
    { type: "plugin:timeline/remove", seq: 6, time: 400, data: { treeId: "t1" } },
  ];
  const trees = replayTimelineTrees(events);
  assert.deepEqual(trees.map((tree) => tree.id).sort(), ["t3"]);
  const result = searchTimelineTrees(trees, "可解释");
  assert.equal(result.length, 1);
  assert.equal(result[0].meta.taskId, "b");
  assert.equal(result[0].meta.treeId, "t3");
  assert.match(result[0].snippet, /可解释/);

  const beforeRemove = searchTimelineTrees(replayTimelineTrees(events.slice(0, 5)), "Memory plan");
  assert.ok(beforeRemove.some((item) => item.meta.kind === "tree" && item.title === "Memory plan v2"));
  const task = searchTimelineTrees(replayTimelineTrees(events.slice(0, 2)), "explainable").find((item) => item.meta.taskId === "a");
  assert.ok(task);
  assert.equal(task.meta.status, "completed");
  assert.match(task.snippet, /explainable recall/);
});
