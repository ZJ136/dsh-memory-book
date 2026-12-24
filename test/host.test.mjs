import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { apply, MEMORY_AGENT_TOOL_NAMES } from "../index.js";

async function makeHost(t, setup, config = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-host-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const storeFile = path.join(dir, "memories.json");
  const tools = new Map();
  let routeHandler = null;
  let core = null;
  let hub = null;
  let affectService = null;
  const ctx = {
    logger: null,
    provide(name, value) { if (name === "memoryBook") core = value; if (name === "memoryHub") hub = value; if (name === "memoryAffect") affectService = value; },
    effect(fn) { return fn(); },
    inject() {},
    tools: { register(definition) { tools.set(definition.name, definition); } },
    webServer: { register(definition) { routeHandler = definition.handler; } },
  };
  if (typeof setup === "function") Object.assign(ctx, await setup(dir));
  apply(ctx, { storeFile, trashRetentionDays: 30, ...config });
  async function route(body, endpoint = "/dsh-memory-book/memory") {
    const text = JSON.stringify(body);
    const req = {
      method: "POST",
      url: endpoint,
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
  return { core, hub, affectService, tools, route, dir, storeFile };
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


test("unified search combines memory, session, workspace, Timeline, and episode sources with availability metadata", async (t) => {
  const sessionId = "session-unified";
  const host = await makeHost(t, async (dir) => {
    const workspace = path.join(dir, "workspace");
    await fs.mkdir(workspace, { recursive: true });
    await fs.writeFile(path.join(workspace, "notes.md"), "Unified memory notes: 薄荷茶 and 时间线\n", "utf8");
    const events = [{
      type: "plugin:timeline/tree",
      seq: 1,
      time: Date.now(),
      data: { tree: { id: "tree-1", title: "Unified plan", description: "Plan for 薄荷茶", createdAt: 1, tasks: [{ id: "task-1", title: "Search 薄荷茶", description: "Review unified search", note: "", details: "", status: "in_progress", updatedAt: Date.now() }] } },
    }];
    return {
      sessionQuery: {
        async filterSessions(filters) {
          return filters?.[0]?.values?.[0] === sessionId ? [{ header: { id: sessionId, cwd: workspace, createdAt: 1 } }] : [];
        },
        async readSession(id) {
          if (id !== sessionId) throw new Error("missing session");
          return { session: { id }, events };
        },
        async searchSessions() {
          return { items: [
            { header: { id: sessionId, origin: null }, bestMatch: { seq: 2, time: Date.now(), snippet: "Session snippet 薄荷茶" } },
            { header: { id: "session-side", origin: "side" }, bestMatch: { seq: 1, time: Date.now(), snippet: "Hidden companion snippet 薄荷茶" } },
            { header: { id: "session-subagent", origin: "subagent" }, bestMatch: { seq: 1, time: Date.now(), snippet: "Subagent snippet 薄荷茶" } },
          ] };
        },
        async readTitleSnapshots(ids) {
          return ids.map((id) => ({ sessionId: id, status: "fulfilled", value: { title: { title: "Unified session" } } }));
        },
      },
    };
  });
  await host.core.remember({ text: "记忆来源：薄荷茶", status: "active" });
  await host.core.remember({ text: "候选不应出现在统一召回：薄荷茶", status: "candidate" });
  await host.core.recordEpisode({ petId: "main", userText: "宠物说薄荷茶", replyText: "薄荷茶回复", ts: Date.now() });

  const response = await host.route({ action: "unified", query: "薄荷茶", sessionId, limit: 30 });
  assert.equal(response.status, 200);
  const body = response.body;
  assert.equal(body.ok, true);
  assert.deepEqual(Object.keys(body.counts).sort(), ["episode", "memory", "session", "timeline", "workspace"]);
  assert.ok(body.items.some((item) => item.source === "memory"));
  assert.ok(body.items.some((item) => item.source === "session"));
  assert.deepEqual(body.items.filter((item) => item.source === "session").map((item) => item.sessionId), [sessionId], "unified session search excludes subagent and hidden side-origin companion threads");
  assert.ok(body.items.some((item) => item.source === "workspace" && item.meta.path === "notes.md" && item.meta.line === 1));
  assert.ok(body.items.some((item) => item.source === "timeline" && item.meta.taskId === "task-1"));
  assert.ok(body.items.some((item) => item.source === "episode"));
  assert.equal(body.items.some((item) => item.title.includes("候选不应")), false);
  assert.equal(body.sources.workspace.available, true);
  assert.equal(body.sources.workspace.root, path.join(host.dir, "workspace"));
  assert.equal(body.sources.timeline.available, true);
  assert.equal(body.sources.session.available, true);
  assert.equal(body.errors.length, 0);

  const tool = host.tools.get("memory_unified_search");
  assert.ok(tool);
  const text = await tool.execute({ query: "薄荷茶", limit: 12 }, { agent: { session: { id: sessionId } } });
  assert.match(text, /memory_unified_search:/);
  assert.match(text, /\[workspace\]/);
  assert.match(text, /notes\.md:1/);
  assert.match(text, /\[timeline\]/);
  assert.match(text, /\[episode\]/);

  const onlyMemory = await host.route({ action: "unified", query: "薄荷茶", sessionId, sources: ["memory"] });
  assert.equal(onlyMemory.status, 200);
  assert.ok(onlyMemory.body.counts.memory >= 1);
  assert.equal(onlyMemory.body.items.every((item) => item.source === "memory"), true);
});


test("host routes and tools expose conflict review, reversible consolidation, and lifecycle maintenance", async (t) => {
  const host = await makeHost(t);
  const like = await host.core.remember({ text: "我喜欢猫", kind: "preference" });
  const dislike = await host.core.remember({ text: "我不喜欢猫", kind: "preference" });
  let response = await host.route({ action: "conflicts", limit: 10 });
  assert.equal(response.status, 200);
  assert.ok(response.body.proposals.some((proposal) => proposal.type === "opposite"));
  const proposal = response.body.proposals.find((item) => item.type === "opposite" && item.entryIds.includes(like.entry.id) && item.entryIds.includes(dislike.entry.id));
  assert.ok(proposal);

  const conflictsTool = host.tools.get("memory_find_conflicts");
  const consolidateTool = host.tools.get("memory_consolidate");
  const lifecycleTool = host.tools.get("memory_lifecycle");
  assert.ok(conflictsTool && consolidateTool && lifecycleTool);
  const conflictsText = await conflictsTool.execute({ limit: 5 });
  assert.match(conflictsText, /memory_find_conflicts:/);
  assert.match(conflictsText, /\[opposite\]/);

  response = await host.route({ action: "createConsolidation", entryIds: proposal.entryIds, text: "用户现在不喜欢猫" });
  assert.equal(response.status, 200);
  const candidateId = response.body.consolidationResult.entry.id;
  assert.equal(response.body.consolidationResult.entry.status, "candidate");
  response = await host.route({ action: "confirm", id: candidateId });
  assert.equal(response.body.entries.some((entry) => entry.id === candidateId && entry.status === "active"), true);
  assert.equal(response.body.entries.some((entry) => entry.id === like.entry.id || entry.id === dislike.entry.id), false);
  assert.ok(response.body.trash.some((record) => record.item.id === like.entry.id));
  assert.ok(response.body.trash.some((record) => record.item.id === dislike.entry.id));

  const dogA = await host.core.remember({ text: "用户喜欢狗", kind: "preference" });
  const dogB = await host.core.remember({ text: "用户不喜欢狗", kind: "preference" });
  const consolidateText = await consolidateTool.execute({ entryIds: [dogA.entry.id, dogB.entry.id], text: "用户现在不喜欢狗" }, { agent: { session: { id: "session-host-test" } } });
  assert.match(consolidateText, /Created consolidation candidate/);
  const lifecycleText = await lifecycleTool.execute({ archiveDays: 0 });
  assert.match(lifecycleText, /memory_lifecycle:/);

  response = await host.route({ action: "lifecycle", archiveDays: 0 });
  assert.equal(response.status, 200);
  assert.equal(response.body.lifecycleResult.archived, 0);
});


test("Memory Hub provider registry, per-agent policy, feedback, and health panel are wired through the Host", async (t) => {
  const host = await makeHost(t, null, { agentPolicies: { default: { sources: ["memory", "custom"], maxResults: 2 } } });
  const memory = await host.core.remember({ text: "统一策略测试记忆" });
  await host.core.remember({ text: "统一策略测试第二记忆" });
  host.hub.registerProvider({
    id: "custom",
    label: "Custom provider",
    recall: async (query) => ({ items: [{ id: "c1", title: "Custom " + query, snippet: "external source", time: Date.now() }] }),
  });
  let response = await host.route({ action: "unified", query: "统一策略", limit: 10 });
  assert.equal(response.status, 200);
  assert.ok(response.body.items.some((item) => item.source === "memory"));
  assert.ok(response.body.items.some((item) => item.source === "custom"));
  assert.ok(response.body.items.length <= 2);
  assert.equal(response.body.policy.applied.includes("default"), true);
  assert.equal(response.body.providers.some((provider) => provider.id === "custom" && provider.kind === "external"), true);

  response = await host.route({ action: "list" });
  assert.equal(response.body.health.providers.external, 1);
  assert.equal(response.body.health.store.path.endsWith("memories.json"), true);
  assert.equal(response.body.health.stats.feedbackHelpful, 0);

  response = await host.route({ action: "feedback", id: memory.entry.id, value: "helpful" });
  assert.equal(response.body.feedbackResult.value, "helpful");
  assert.equal(response.body.feedbackResult.feedback.helpful, 1);
  assert.equal(response.body.health, undefined, "mutation snapshots do not pay for health by default");
  assert.equal(response.body.entries.find((entry) => entry.id === memory.entry.id).feedback.helpful, 1);
  response = await host.route({ action: "health" });
  assert.equal(response.body.health.stats.feedbackHelpful, 1);

  const feedbackTool = host.tools.get("memory_feedback");
  assert.ok(feedbackTool);
  const feedbackText = await feedbackTool.execute({ id: memory.entry.id, value: "not_helpful" });
  assert.match(feedbackText, /Recorded not helpful feedback/);
  response = await host.route({ action: "feedback", id: memory.entry.id, value: "bad" });
  assert.equal(response.status, 400);
});



test("memory_search fallback excludes side-origin companion threads alongside subagents", async (t) => {
  const host = await makeHost(t, async () => ({
    sessionQuery: {
      async searchSessions() { throw new Error("index unavailable"); },
      async filterSessions() {
        return [
          { header: { id: "session-visible" } },
          { header: { id: "session-side", origin: "side" } },
          { header: { id: "session-subagent", origin: "subagent" } },
        ];
      },
      async filterEvents(id) {
        if (id === "session-visible" || id === "session-side") return [{ seq: 3, time: 10, text: "隐藏线程也在搜索 薄荷茶" }];
        return [];
      },
      async readTitleSnapshots(ids) {
        return ids.map((id) => ({ sessionId: id, status: "fulfilled", value: { title: { title: id } } }));
      },
    },
  }));
  const tool = host.tools.get("memory_search");
  const text = await tool.execute({ query: "薄荷茶", limit: 10 }, { agent: { session: { id: "session-caller" } } });
  assert.match(text, /session-visible/);
  assert.doesNotMatch(text, /session-side/);
  assert.doesNotMatch(text, /session-subagent/);
});

test("memory_search and memory_recall tools respect Memory Hub read policies", async (t) => {
  let searchCalls = 0;
  const host = await makeHost(t, async () => ({
    sessionQuery: {
      async filterSessions(filters) {
        const id = filters?.[0]?.values?.[0];
        if (id === "session-policy") return [{ header: { id, agentPreset: "restricted", cwd: null } }];
        if (id === "session-blocked") return [{ header: { id, agentPreset: null, cwd: null } }];
        return [];
      },
      async searchSessions() { searchCalls += 1; return { items: [] }; },
      async readTitleSnapshots() { return []; },
      async readSession() { return { events: [] }; },
    },
  }), {
    agentPolicies: {
      "preset:restricted": { sources: ["memory"], maxResults: 1 },
      "session:session-blocked": { enabled: false },
    },
  });
  await host.core.remember({ text: "策略限制记忆甲", importance: 5 });
  await host.core.remember({ text: "策略限制记忆乙", importance: 4 });
  const recall = host.tools.get("memory_recall");
  const search = host.tools.get("memory_search");
  const policyExec = { agent: { session: { id: "session-policy" } } };

  const recalled = await recall.execute({ query: "策略限制", limit: 6 }, policyExec);
  assert.match(recalled, /memory_recall:/);
  assert.equal((recalled.match(/id=mem_/g) || []).length, 1, "maxResults from the agent policy caps memory_recall");
  const blockedSearch = await search.execute({ query: "策略", limit: 6 }, policyExec);
  assert.match(blockedSearch, /memory_search blocked: Memory Hub policy/);
  assert.equal(searchCalls, 0, "a blocked session source does not touch session search");

  const blockedExec = { agent: { session: { id: "session-blocked" } } };
  const blockedRecall = await recall.execute({ query: "策略", limit: 6 }, blockedExec);
  assert.match(blockedRecall, /memory_recall blocked: Memory Hub policy/);
  const blockedSearchAgain = await search.execute({ query: "策略", limit: 6 }, blockedExec);
  assert.match(blockedSearchAgain, /memory_search blocked: Memory Hub policy/);

  const rawBlocked = await host.route({ query: "策略", sessionId: "session-blocked" }, "/dsh-memory-book/search");
  assert.equal(rawBlocked.status, 403);
  assert.equal(rawBlocked.body.code, "POLICY_BLOCKED");
  assert.equal(searchCalls, 0);
});


test("workbench, search capture, provenance, source feedback, and confirmation conflicts form the 2.0 review loop", async (t) => {
  const host = await makeHost(t);
  const original = await host.core.remember({ text: "我喜欢猫", kind: "preference" });
  const candidate = await host.core.remember({ text: "我不喜欢猫", kind: "preference", status: "candidate" });

  let response = await host.route({ action: "workbench" });
  assert.equal(response.status, 200);
  assert.equal(response.body.candidates.count, 1);
  assert.equal(response.body.conflicts.count, 0);
  assert.equal(response.body.expiredTrash.count, 0);

  response = await host.route({ action: "confirm", id: candidate.entry.id });
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.body.conflictWarnings));
  assert.ok(response.body.conflictWarnings.some((proposal) => proposal.entryIds.includes(candidate.entry.id) && proposal.entryIds.includes(original.entry.id)));
  assert.equal(response.body.entries.filter((entry) => entry.status === "active" && (entry.id === candidate.entry.id || entry.id === original.entry.id)).length, 2, "a warning never auto-merges or blocks confirmation");

  response = await host.route({ action: "workbench" });
  assert.ok(response.body.conflicts.count >= 1);

  const capturable = {
    source: "workspace",
    id: "workspace:notes.md:7",
    title: "notes.md:7",
    snippet: "用户喜欢薄荷茶，尤其是冰镇。",
    time: 1234,
    meta: { path: "notes.md", line: 7 },
  };
  response = await host.route({ action: "saveSearchResult", item: capturable });
  assert.equal(response.status, 200);
  assert.equal(response.body.captureResult.created, true);
  const capturedId = response.body.captureResult.id;
  const captured = await host.core.get(capturedId);
  assert.equal(captured.status, "candidate");
  assert.equal(captured.tags.includes("search-capture"), true);
  assert.ok(captured.evidence.some((evidence) => evidence.source === "workspace" && evidence.path === "notes.md" && evidence.line === 7));
  assert.ok(captured.text.includes("薄荷茶"));

  response = await host.route({ action: "saveSearchResult", item: capturable });
  assert.equal(response.body.captureResult.created, false);
  assert.equal((await host.core.get(capturedId)).evidence.length, 1, "capturing the same result again does not duplicate its evidence");

  response = await host.route({ action: "provenance", id: capturedId });
  assert.equal(response.status, 200);
  assert.equal(response.body.entry.id, capturedId);
  assert.ok(response.body.evidence.some((evidence) => evidence.source === "workspace" && evidence.path === "notes.md"));
  const provenanceTool = host.tools.get("memory_provenance");
  const provenanceText = await provenanceTool.execute({ id: capturedId });
  assert.match(provenanceText, /workspace/);
  assert.match(provenanceText, /notes\.md:7/);

  response = await host.route({ action: "sourceFeedback", source: "workspace", value: "helpful" });
  assert.equal(response.status, 200);
  assert.equal(response.body.sourceFeedback.workspace.helpful, 1);
  const sourceFeedbackTool = host.tools.get("memory_source_feedback");
  const sourceText = await sourceFeedbackTool.execute({ source: "workspace", value: "not_helpful" });
  assert.match(sourceText, /helpful 1, not helpful 1/);
  const health = await host.route({ action: "health" });
  assert.equal(health.body.health.stats.sourceFeedbackHelpful, 1);
  assert.equal(health.body.health.stats.sourceFeedbackNotHelpful, 1);
  assert.equal(health.body.health.sourceFeedback.workspace.helpful, 1);
  response = await host.route({ action: "sourceFeedback", source: "Bad Source", value: "helpful" });
  assert.equal(response.status, 400);

  await host.core.remember({ text: "我喜欢狗", kind: "preference" });
  await host.core.remember({ text: "我不喜欢狗", kind: "preference", status: "candidate" });
  response = await host.route({ action: "bulkCandidates", decision: "confirm" });
  assert.equal(response.status, 200);
  assert.ok(response.body.conflictWarnings.length >= 1, "bulk confirmation also reports conflicts for newly confirmed candidates");
  assert.ok(response.body.conflictWarnings.some((proposal) => proposal.entryIds.some((id) => id === response.body.entries.find((entry) => entry.text === "我不喜欢狗").id)));
});


test("workbench counts stale active memories and expired trash, then reflects maintenance", async (t) => {
  const now = Date.now();
  const old = now - 40 * 24 * 60 * 60 * 1000;
  const expired = now - 10 * 24 * 60 * 60 * 1000;
  const host = await makeHost(t, async (dir) => {
    await fs.writeFile(path.join(dir, "memories.json"), JSON.stringify({
      version: 1,
      entries: [
        { id: "mem_old", text: "旧记忆", kind: "fact", scope: "user", status: "active", createdAt: old, updatedAt: old },
        { id: "mem_pinned", text: "置顶旧记忆", kind: "fact", scope: "user", status: "active", pinned: true, createdAt: old, updatedAt: old },
        { id: "mem_candidate", text: "待确认候选", kind: "fact", scope: "user", status: "candidate", createdAt: now, updatedAt: now },
      ],
      episodes: [],
      exclusions: { sessions: [], pets: [] },
      trash: [{ kind: "entry", item: { id: "mem_trashed", text: "回收站旧条目", kind: "fact", scope: "user", status: "active" }, deletedAt: expired, expiresAt: expired }],
      sourceFeedback: {},
    }), "utf8");
  }, { staleAfterDays: 30 });

  let response = await host.route({ action: "workbench" });
  assert.equal(response.status, 200);
  assert.equal(response.body.candidates.count, 1);
  assert.equal(response.body.stale.count, 1, "only unpinned stale active memories are actionable");
  assert.equal(response.body.stale.archiveDays, 30);
  assert.equal(response.body.expiredTrash.count, 1);

  response = await host.route({ action: "purgeTrash", expiredOnly: true });
  assert.equal(response.body.removed, 1);
  response = await host.route({ action: "lifecycle", archiveDays: 30, purgeExpiredTrash: false });
  assert.equal(response.body.lifecycleResult.archived, 1);
  response = await host.route({ action: "workbench" });
  assert.equal(response.body.stale.count, 0);
  assert.equal(response.body.expiredTrash.count, 0);
  assert.equal(response.body.candidates.count, 1);
});


test("affect actions stay separate from memory, workbench, and health memory counts", async (t) => {
  const host = await makeHost(t);
  const memory = await host.core.remember({ text: "用户喜欢薄荷茶", kind: "preference", importance: 2 });
  const memoryBefore = await host.core.get(memory.entry.id);
  const statsBefore = await host.core.stats();

  let response = await host.route({
    action: "markAffect",
    owner: "persona:maid",
    sessionId: "session-affect",
    targetType: "memory",
    targetId: memory.entry.id,
    salience: 5,
    tags: ["important-to-me", "warm"],
    note: "女仆觉得这条很温暖",
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.created, true);
  assert.equal(response.body.affectRecord.salience, 5);
  assert.equal(response.body.affectRecord.createdBy, "host");
  assert.equal(response.body.affectRecord.updatedBy, "host");
  assert.equal(response.body.affectRecord.revision, 1);
  const affectId = response.body.affectRecord.id;
  assert.deepEqual(await host.core.get(memory.entry.id), memoryBefore, "marking affect leaves the memory entry unchanged");
  assert.deepEqual(await host.core.stats(), statsBefore, "marking affect leaves memory stats unchanged");

  response = await host.route({ action: "listAffect", owner: "persona:maid" });
  assert.equal(response.status, 200);
  assert.equal(response.body.affect.length, 1);
  assert.equal(response.body.affect[0].id, affectId);
  assert.equal(response.body.affect[0].revision, 1);
  assert.equal(response.body.affectSummary.active, 1);

  response = await host.route({ action: "markAffect", owner: "persona:maid", sessionId: "session-affect", targetType: "memory", targetId: memory.entry.id, salience: 4 });
  assert.equal(response.body.created, false);
  assert.equal(response.body.affectRecord.createdBy, "host");
  assert.equal(response.body.affectRecord.revision, 2);

  const workbench = await host.route({ action: "workbench" });
  assert.equal(workbench.body.candidates.count, 0);
  assert.equal(workbench.body.conflicts.count, 0);
  const health = await host.route({ action: "health" });
  assert.equal(health.body.health.affect.active, 1);
  assert.equal(health.body.health.affect.byOwner["persona:maid"], 1);
  assert.equal(health.body.health.stats.active, 1, "health memory counts still count only the real memory");

  response = await host.route({ action: "forgetAffect", id: affectId });
  assert.equal(response.status, 200);
  assert.equal(response.body.forgotAffect.id, affectId);
  response = await host.route({ action: "listAffect" });
  assert.equal(response.body.affect.length, 0);

  await host.route({ action: "markAffect", owner: "persona:maid", targetId: memory.entry.id, salience: 3 });
  response = await host.route({ action: "clearAffect", all: true });
  assert.equal(response.body.removed, 1);
  response = await host.route({ action: "listAffect" });
  assert.equal(response.body.affect.length, 0);

  await host.route({ action: "markAffect", owner: "persona:maid", targetId: memory.entry.id, salience: 4 });
  response = await host.route({ action: "forget", id: memory.entry.id });
  assert.equal(response.status, 200);
  response = await host.route({ action: "listAffect" });
  assert.equal(response.body.affect.length, 0, "forgetting a memory also clears its affect annotations");

  response = await host.route({ action: "markAffect", owner: "persona:maid", targetId: "mem_missing", salience: 4 });
  assert.equal(response.status, 404);
});


test("memory_affect tools derive owner/session from runtime and respect owner isolation", async (t) => {
  const host = await makeHost(t, async () => ({
    sessionQuery: {
      async filterSessions(filters) {
        const id = filters?.[0]?.values?.[0];
        const presets = { "session-maid-a": "maid", "session-maid-b": "maid", "session-butler": "butler" };
        return presets[id] ? [{ header: { id, agentPreset: presets[id], cwd: null } }] : [];
      },
      async searchSessions() { return { items: [] }; },
      async readTitleSnapshots() { return []; },
      async readSession() { return { events: [] }; },
    },
  }), { maxAffectPerOwner: 2 });

  assert.equal(typeof host.affectService.getContext, "function");
  const memory = await host.core.remember({ text: "用户喜欢薄荷茶", kind: "preference", importance: 2 });
  const memoryBefore = await host.core.get(memory.entry.id);
  const mark = host.tools.get("memory_affect_mark");
  const get = host.tools.get("memory_affect_get");
  const forget = host.tools.get("memory_affect_forget");
  const execA = { agent: { session: { id: "session-maid-a" } } };
  const execB = { agent: { session: { id: "session-maid-b" } } };
  const execButler = { agent: { session: { id: "session-butler" } } };

  const markedText = await mark.execute({ targetId: memory.entry.id, salience: 5, tags: ["important-to-me", "warm"], note: "女仆觉得这条很温暖" }, execA);
  assert.match(markedText, /Created affect marker aff_/);
  assert.match(markedText, /persona:maid/);
  assert.deepEqual(await host.core.get(memory.entry.id), memoryBefore, "an affect tool never changes memory content");
  assert.equal((await host.core.stats()).active, 1);
  const records = await host.affectService.list({ owner: "persona:maid" });
  assert.equal(records.length, 1);
  assert.equal(records[0].sessionId, "session-maid-a");
  assert.equal(records[0].targetId, memory.entry.id);
  assert.equal(records[0].salience, 5);
  assert.equal(records[0].createdBy, "agent");
  assert.equal(records[0].revision, 1);

  const visibleA = await get.execute({}, execA);
  assert.match(visibleA, /salience 5/);
  assert.match(visibleA, /important-to-me/);
  assert.match(visibleA, /warm/);
  const hiddenB = await get.execute({}, execB);
  assert.match(hiddenB, /no affect markers for persona:maid/);
  assert.equal((await get.execute({}, execButler)).includes("persona:maid"), false);

  assert.match(await forget.execute({ id: records[0].id }, execButler), /no removable affect marker/);
  assert.equal((await host.affectService.list({ owner: "persona:maid" })).length, 1);
  assert.match(await forget.execute({ id: records[0].id }, execB), /no removable affect marker/);
  assert.equal((await host.affectService.list({ owner: "persona:maid" })).length, 1);
  const removedText = await forget.execute({ id: records[0].id }, execA);
  assert.match(removedText, /Removed affect marker/);
  assert.equal((await host.affectService.list({ owner: "persona:maid" })).length, 0);

  await host.affectService.mark({ owner: "persona:maid", targetType: "persona", targetId: "persona:maid", salience: 3 });
  const ownerWideB = await get.execute({}, execB);
  assert.match(ownerWideB, /1 affect marker/);
  assert.match(ownerWideB, /target: persona persona:maid/);
  const context = await host.affectService.getContext({ owner: "persona:maid", sessionId: "session-maid-b" });
  assert.equal(context.count, 1);
});


test("petProfiles and markPetAffect expose read-only dsh-pet persona and manual pet affect writes", async (t) => {
  const petDir = await fs.mkdtemp(path.join(os.tmpdir(), "memory-book-pet-profile-host-"));
  t.after(() => fs.rm(petDir, { recursive: true, force: true }));
  await fs.writeFile(path.join(petDir, "main-config.jsonc"), "{ \"pets\": [{ \"id\": \"main\", \"name\": \"小鲸\", \"whisperPrompt\": \"温柔、好奇的小鲸\" }] }");
  const host = await makeHost(t, undefined, { dshPetDataDir: petDir, recallBudget: { affectLimit: 2, maxAffectChars: 300 } });
  const memory = await host.core.remember({ text: "用户喜欢薄荷茶", kind: "preference" });

  let response = await host.route({ action: "petProfiles" });
  assert.equal(response.status, 200);
  assert.equal(response.body.available, true);
  assert.equal(response.body.profiles.length, 1);
  assert.equal(response.body.profiles[0].owner, "pet:main");
  assert.equal(response.body.profiles[0].name, "小鲸");
  assert.equal(response.body.profiles[0].persona, "温柔、好奇的小鲸");
  assert.equal(response.body.profiles[0].personaSource, "instance");
  assert.equal(response.body.petAffect.enabled, true);
  assert.equal(response.body.petAffect.affectLimit, 2);
  assert.equal(response.body.petAffect.maxAffectChars, 300);

  response = await host.route({ action: "markPetAffect", petId: "main", targetId: memory.entry.id, salience: 5, tags: ["warm"], note: "和主人喝茶很开心" });
  assert.equal(response.status, 200);
  assert.equal(response.body.affectRecord.owner, "pet:main");
  assert.equal(response.body.affectRecord.sessionId, undefined);
  assert.equal(response.body.affectRecord.targetId, memory.entry.id);
  assert.equal(response.body.affectRecord.salience, 5);
  assert.equal(response.body.affectRecord.createdBy, "manual");
  assert.equal(response.body.affectRecord.updatedBy, "manual");
  assert.equal(response.body.affectRecord.revision, 1);
  assert.equal((await host.core.listAffect({ owner: "pet:main" })).length, 1);

  response = await host.route({ action: "markPetAffect", petId: "main", targetType: "persona", salience: 3, tags: ["identity"] });
  assert.equal(response.status, 200);
  assert.equal(response.body.affectRecord.targetType, "persona");
  assert.equal(response.body.affectRecord.targetId, "pet:main");

  response = await host.route({ action: "affectHistory", limit: 50 });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.affectHistory.slice(-2).map((event) => event.action), ["created", "created"]);
  assert.equal(response.body.affectHistory[response.body.affectHistory.length - 1].source, "manual");
  const historyCount = response.body.affectHistory.length;

  response = await host.route({ action: "petAffectPreview", petId: "main", query: "薄荷茶" });
  assert.equal(response.status, 200);
  assert.equal(response.body.preview.enabled, true);
  assert.equal(response.body.preview.paused, false);
  assert.equal(response.body.preview.hasContent, true);
  assert.ok(response.body.preview.text.includes("情感标记"));
  assert.ok(response.body.preview.text.includes("warm"));
  assert.equal((await host.route({ action: "affectHistory", limit: 50 })).body.affectHistory.length, historyCount, "preview is read-only");

  response = await host.route({ action: "markPetAffect", petId: "bad id", targetId: memory.entry.id, salience: 3 });
  assert.equal(response.status, 400);
  assert.equal(response.body.code, "INVALID_PET");

  await host.core.setExclusion("pet", "main", true);
  response = await host.route({ action: "markPetAffect", petId: "main", targetId: memory.entry.id, salience: 4 });
  assert.equal(response.status, 400);
  assert.equal(response.body.code, "EXCLUDED");
  assert.equal((await host.core.listAffect({ owner: "pet:main" })).length, 2, "paused writes do not change existing markers");
  response = await host.route({ action: "petAffectPreview", petId: "main", query: "薄荷茶" });
  assert.equal(response.body.preview.paused, true);
  assert.equal(response.body.preview.text.includes("情感标记"), false);

  response = await host.route({ action: "clearAffectHistory" });
  assert.equal(response.status, 200);
  assert.ok(response.body.removed >= 2);
  assert.equal(response.body.remaining, 0);
  assert.deepEqual((await host.route({ action: "affectHistory", limit: 50 })).body.affectHistory, []);
});


test("affectPolicies restrict affect tool read/write by preset and session", async (t) => {
  const host = await makeHost(t, async () => ({
    sessionQuery: {
      async filterSessions(filters) {
        const id = filters?.[0]?.values?.[0];
        const presets = { "session-restricted": "restricted", "session-open": "open" };
        return presets[id] ? [{ header: { id, agentPreset: presets[id], cwd: null } }] : [];
      },
      async searchSessions() { return { items: [] }; },
      async readTitleSnapshots() { return []; },
      async readSession() { return { events: [] }; },
    },
  }), { affectPolicies: { default: { read: true, write: true }, "preset:restricted": { read: false, write: true }, "session:session-restricted": { write: false } } });

  const memory = await host.core.remember({ text: "用户喜欢薄荷茶", kind: "preference" });
  const mark = host.tools.get("memory_affect_mark");
  const get = host.tools.get("memory_affect_get");
  const forget = host.tools.get("memory_affect_forget");
  const restricted = { agent: { session: { id: "session-restricted" } } };
  const open = { agent: { session: { id: "session-open" } } };

  assert.match(await get.execute({}, restricted), /memory_affect_get blocked: affect read access is disabled/);
  assert.match(await mark.execute({ targetId: memory.entry.id, salience: 3 }, restricted), /memory_affect_mark blocked: affect write access is disabled/);
  assert.match(await forget.execute({ id: "aff_x" }, restricted), /memory_affect_forget blocked: affect write access is disabled/);
  assert.equal((await host.core.listAffect({})).length, 0);
  assert.match(await get.execute({}, open), /no affect markers/);
  assert.match(await mark.execute({ targetId: memory.entry.id, salience: 3 }, open), /Created affect marker/);
});

test("agentOnboarding reports preset roster and policies; memory_agent_context is a read-only onboarding self-check", async (t) => {
  const host = await makeHost(t, async () => ({
    agentPresets: {
      defaultId: "standard",
      async list() {
        return [
          { id: "standard", name: "Standard", description: "Coding agent", order: 1 },
          { id: "researcher", name: "Researcher", order: 5 },
          { id: "broken-agent", name: "Broken", broken: "missing required service" },
        ];
      },
    },
    sessionQuery: {
      async filterSessions(filters) {
        const id = filters?.[0]?.values?.[0];
        const presets = { "session-researcher": "researcher", "session-standard": "standard" };
        return presets[id] ? [{ header: { id, agentPreset: presets[id], cwd: null } }] : [];
      },
      async searchSessions() { return { items: [] }; },
      async readTitleSnapshots() { return []; },
      async readSession() { return { events: [] }; },
    },
  }), { agentPolicies: { "preset:researcher": { sources: ["memory"], maxResults: 5 } }, affectPolicies: { "preset:researcher": { read: false } } });

  let response = await host.route({ action: "agentOnboarding" });
  assert.equal(response.status, 200);
  assert.equal(response.body.presetSource, "agentPresets");
  assert.equal(response.body.defaultPreset, "standard");
  assert.equal(response.body.presets.length, 3);
  const standard = response.body.presets.find((preset) => preset.id === "standard");
  const researcher = response.body.presets.find((preset) => preset.id === "researcher");
  const broken = response.body.presets.find((preset) => preset.id === "broken-agent");
  assert.equal(standard.owner, "persona:standard");
  assert.equal(standard.agentPolicy.enabled, true);
  assert.equal(researcher.owner, "persona:researcher");
  assert.deepEqual(researcher.agentPolicy.sources, ["memory"]);
  assert.equal(researcher.agentPolicy.maxResults, 5);
  assert.equal(researcher.affectPolicy.read, false);
  assert.equal(researcher.affectPolicy.write, true);
  assert.ok(researcher.warnings.some((warning) => warning.includes("affect reads are disabled")));
  assert.ok(broken.warnings.some((warning) => warning.includes("activation failed")));
  assert.ok(response.body.tools.includes("memory_agent_context"));
  assert.ok(response.body.tools.includes("memory_affect_mark"));
  assert.deepEqual([...response.body.tools].sort(), [...host.tools.keys()].sort(), "the onboarding tool list matches registered Memory Book tools");

  response = await host.route({ action: "agentOnboarding", preset: "researcher" });
  assert.equal(response.status, 200);
  assert.equal(response.body.presets.length, 1);
  assert.equal(response.body.requestedPreset, "researcher");
  response = await host.route({ action: "agentOnboarding", preset: "does-not-exist" });
  assert.equal(response.status, 404);
  assert.equal(response.body.code, "NOT_FOUND");

  const plain = await makeHost(t);
  response = await plain.route({ action: "agentOnboarding" });
  assert.equal(response.status, 200);
  assert.equal(response.body.presetSource, "unavailable");
  assert.deepEqual(response.body.presets, []);

  const contextTool = host.tools.get("memory_agent_context");
  assert.ok(contextTool);
  const before = await host.core.stats();
  const text = await contextTool.execute({}, { agent: { session: { id: "session-researcher" } } });
  assert.match(text, /agentPreset: researcher/);
  assert.match(text, /affectOwner: persona:researcher/);
  assert.match(text, /unifiedRead: enabled · sources=memory · maxResults=5/);
  assert.match(text, /affectRead: disabled · affectWrite: enabled/);
  assert.match(text, /memoryCounts: active=/);
  assert.match(text, /Memory Book tools: .*memory_agent_context/);
  const after = await host.core.stats();
  assert.equal(after.active, before.active);
  assert.equal(after.candidate, before.candidate);
});

test("memory tools use the live agent preset after a session switches presets", async (t) => {
  const liveSessions = new Map([["session-switched", { id: "session-switched" }], ["session-created", { id: "session-created" }]]);
  const host = await makeHost(t, async () => ({
    agentPresets: {
      defaultId: "ptc",
      async list() { return [{ id: "ptc", name: "PTC" }, { id: "researcher", name: "Researcher" }]; },
      presetForSession(session) { return session.id === "session-switched" ? "researcher" : "ptc"; },
    },
    sessions: { get(id) { return liveSessions.get(id); } },
    sessionQuery: {
      async filterSessions(filters) {
        const id = filters?.[0]?.values?.[0];
        return [{ header: { id, agentPreset: "ptc", cwd: null } }];
      },
      async searchSessions() { return { items: [] }; },
      async readTitleSnapshots() { return []; },
      async readSession() { return { events: [] }; },
    },
  }), { affectPolicies: { "preset:researcher": { read: false, write: true } } });

  const contextTool = host.tools.get("memory_agent_context");
  const switched = await contextTool.execute({}, { agent: { session: { id: "session-switched" } } });
  assert.match(switched, /agentPreset: researcher/, "the live registry projection wins over the stale header");
  assert.match(switched, /affectOwner: persona:researcher/);
  assert.match(switched, /affectRead: disabled/);
  const original = await contextTool.execute({}, { agent: { session: { id: "session-created" } } });
  assert.match(original, /agentPreset: ptc/);

  const getAffect = host.tools.get("memory_affect_get");
  assert.match(await getAffect.execute({}, { agent: { session: { id: "session-switched" } } }), /blocked/);
  assert.match(await getAffect.execute({}, { agent: { session: { id: "session-created" } } }), /no affect markers/);
});
