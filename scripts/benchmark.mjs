/**
 * Synthetic Memory Book core benchmark.
 * Usage: node scripts/benchmark.mjs [entryCount]
 */
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMemoryCore } from "../memory-core.js";

const requested = process.argv.slice(2).find((arg) => /^[0-9]+$/.test(arg));
const count = Number.parseInt(requested || "4000", 10);
if (!Number.isFinite(count) || count < 10 || count > 50000) {
  console.error("entryCount must be between 10 and 50000");
  process.exit(2);
}

const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-bench-"));
try {
  const filePath = path.join(dir, "memories.json");
  const seed = createMemoryCore({ filePath, log: null });
  const sample = (await seed.remember({ text: "用户喜欢薄荷茶，周末常去公园散步。", kind: "preference", tags: ["tea", "park"] })).entry;
  const stamp = Date.now();
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    entries.push({
      ...sample,
      id: "mem_bench_" + i,
      text: "记录 " + i + "：用户喜欢薄荷茶，周末常去公园散步，偶尔喝咖啡和看纪录片。关键词 alpha" + (i % 50),
      tags: ["tea", "park", "tag" + (i % 20)],
      updatedAt: stamp - i * 1000,
    });
  }
  await fs.writeFile(filePath, JSON.stringify({
    version: 1,
    createdAt: stamp,
    updatedAt: stamp,
    entries,
    episodes: [],
    exclusions: { sessions: [], pets: [] },
    trash: [],
    sourceFeedback: {},
    affect: [],
    affectHistory: [],
  }, null, 2));

  const core = createMemoryCore({ filePath, log: null });
  await core.list({ limit: 1 });
  const queries = ["薄荷茶", "周末 公园", "alpha7", "咖啡 纪录片", "用户喜欢薄荷茶", "nonexistentzzz"];
  for (let warm = 0; warm < 2; warm += 1) {
    for (const query of queries) {
      await core.list({ query, limit: 10 });
      await core.recall({ query, limit: 5 });
    }
  }
  const rounds = 100;
  const time = async (fn) => {
    const started = performance.now();
    let rows = 0;
    for (let round = 0; round < rounds; round += 1) {
      for (const query of queries) {
        const result = await fn(query);
        rows += Array.isArray(result) ? result.length : 0;
      }
    }
    return { ms: (performance.now() - started) / (rounds * queries.length), rows };
  };
  const list = await time((query) => core.list({ query, limit: 10 }));
  const recall = await time((query) => core.recall({ query, limit: 5 }));
  console.log("Memory Book core benchmark (synthetic entries: " + count + ")");
  console.log("list   query: " + list.ms.toFixed(3) + " ms/call (rows " + list.rows + ")");
  console.log("recall query: " + recall.ms.toFixed(3) + " ms/call (rows " + recall.rows + ")");
} finally {
  await fs.rm(dir, { recursive: true, force: true });
}
