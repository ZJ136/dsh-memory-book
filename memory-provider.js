/**
 * dsh-pet adapter for the shared Memory Core.
 *
 * Registers through dsh-pet's existing ChatMemoryProvider contract
 * (petApi7340.memory.register). recall() injects an evidence block into the
 * prepared request; capture() stores a source-linked episode and extracts
 * explicit "remember ..." memories plus a small set of unconfirmed candidates.
 */
import { extractExplicitMemory, extractCandidateMemories } from "./memory-core.js";
import { createMemoryAffectService, ownerForPet } from "./memory-affect.js";

const KIND_LABELS = { fact: "事实", preference: "偏好", relation: "关系", event: "事件", promise: "约定", note: "备注" };

export const DEFAULT_RECALL_BUDGET = Object.freeze({ memoryLimit: 5, episodeLimit: 2, maxChars: 2600, maxMemoryChars: 320, maxEpisodeChars: 220, affectLimit: 0, maxAffectChars: 280 });

export function normalizeRecallBudget(value) {
  const input = value && typeof value === "object" ? value : {};
  const int = (candidate, fallback, min, max) => Number.isFinite(candidate) ? Math.max(min, Math.min(max, Math.floor(candidate))) : fallback;
  return {
    memoryLimit: int(input.memoryLimit, DEFAULT_RECALL_BUDGET.memoryLimit, 1, 20),
    episodeLimit: int(input.episodeLimit, DEFAULT_RECALL_BUDGET.episodeLimit, 0, 10),
    maxChars: int(input.maxChars, DEFAULT_RECALL_BUDGET.maxChars, 200, 12000),
    maxMemoryChars: int(input.maxMemoryChars, DEFAULT_RECALL_BUDGET.maxMemoryChars, 80, 1000),
    maxEpisodeChars: int(input.maxEpisodeChars, DEFAULT_RECALL_BUDGET.maxEpisodeChars, 80, 1000),
    affectLimit: int(input.affectLimit, DEFAULT_RECALL_BUDGET.affectLimit, 0, 10),
    maxAffectChars: int(input.maxAffectChars, DEFAULT_RECALL_BUDGET.maxAffectChars, 80, 1200),
  };
}

function clip(value, max) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return text.slice(0, max - 1) + "…";
}

function isoDate(ms) {
  if (!Number.isFinite(ms)) return "";
  try { return new Date(ms).toISOString().slice(0, 10); } catch { return ""; }
}

export function formatPetEvidence(memories, episodes, recallBudget) {
  const budget = normalizeRecallBudget(recallBudget);
  const parts = ["以下是从长期记忆中检索到的相关信息，供你参考；与用户这次说的话冲突时，以用户为准："];
  if (memories.length > 0) {
    parts.push("[长期记忆]");
    for (const entry of memories) {
      const label = KIND_LABELS[entry.kind] || "记忆";
      const pin = entry.pinned ? "·置顶" : "";
      parts.push("- [" + label + pin + "] " + isoDate(entry.updatedAt || entry.createdAt) + "：" + clip(entry.text, budget.maxMemoryChars));
    }
  }
  if (episodes.length > 0) {
    parts.push("[相关宠物对话片段]");
    for (const episode of episodes) {
      parts.push("- " + isoDate(episode.ts) + " 用户：" + clip(episode.userText, budget.maxEpisodeChars));
      parts.push("  宠物：" + clip(episode.replyText, budget.maxEpisodeChars));
    }
  }
  let block = parts.join("\n");
  if (block.length > budget.maxChars) block = block.slice(0, budget.maxChars - 1) + "…";
  return block;
}

export function formatPetAffectContext(memories, affectRecords, recallBudget, options = {}) {
  const budget = normalizeRecallBudget(recallBudget);
  if (budget.affectLimit <= 0 || !Array.isArray(memories) || !Array.isArray(affectRecords)) return "";
  const byId = new Map(memories.map((entry) => [entry.id, entry]));
  const owner = typeof options.owner === "string" ? options.owner : "";
  const visible = affectRecords
    .filter((record) => record && (
      (record.targetType === "memory" && byId.has(record.targetId))
      || (record.targetType === "persona" && owner !== "" && (!record.targetId || record.targetId === owner))
    ))
    .slice(0, budget.affectLimit);
  if (visible.length === 0) return "";
  const parts = ["以下是你自己的情感标记（可能针对已经回忆起的记忆，或你自己的角色/人格设定）。它们只代表你的感受和表达优先级，不是关于用户的新事实，也不会改变事实检索；与用户当前说法冲突时，以用户为准。"];
  for (const record of visible) {
    const bits = ["你的重视度 " + record.salience + "/5"];
    if (Array.isArray(record.tags) && record.tags.length > 0) bits.push("标签：" + record.tags.join("、"));
    if (record.note) bits.push("备注：" + clip(record.note, 120));
    if (record.targetType === "persona") {
      parts.push("- 对你自己的角色/人格设定：" + bits.join("；"));
      continue;
    }
    const memory = byId.get(record.targetId);
    parts.push("- 对「" + clip(memory.text, budget.maxMemoryChars) + "」：" + bits.join("；"));
  }
  let blockText = parts.join("\n");
  if (blockText.length > budget.maxAffectChars) blockText = blockText.slice(0, budget.maxAffectChars - 1) + "…";
  return blockText;
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

export function createPetMemoryProvider(options) {
  const opts = options || {};
  const core = opts.core;
  if (!core) throw new Error("createPetMemoryProvider requires a Memory Core");
  const id = opts.id || "memory-book";
  const name = opts.name || "回忆册长期记忆";
  const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : 5000;
  const log = opts.log || null;
  const recallBudget = normalizeRecallBudget(opts.recallBudget);
  const affectService = opts.affectService || createMemoryAffectService(core);

  async function rememberSafely(input) {
    try { return await core.remember(input); }
    catch (error) {
      if (log && typeof log.warn === "function") log.warn("[memory-book] pet memory write failed: " + errorMessage(error));
      return null;
    }
  }

  async function recall(req, signal) {
    if (!req || !req.prepared || typeof req.prepared.userText !== "string") return undefined;
    if (signal && signal.aborted) return undefined;
    const petId = typeof req.petId === "string" ? req.petId.trim() : "";
    const scopes = ["user", "global"];
    if (petId !== "") scopes.push("pet:" + petId);
    const query = typeof req.userText === "string" ? req.userText : "";
    const [memories, episodes] = await Promise.all([
      core.recall({ query, scopes, limit: recallBudget.memoryLimit, includePinned: true }),
      petId === "" || recallBudget.episodeLimit === 0 ? Promise.resolve([]) : core.searchEpisodes({ query, petId, limit: recallBudget.episodeLimit }),
    ]);
    if (signal && signal.aborted) return undefined;
    const petOwner = petId !== "" ? ownerForPet(petId) : null;
    let affectRecords = [];
    if (petOwner !== null && recallBudget.affectLimit > 0) {
      try {
        const exclusions = await core.getExclusions();
        const paused = exclusions.pets.includes("*") || exclusions.pets.includes(petId);
        if (!paused) {
          const context = await affectService.getContext({ owner: petOwner });
          affectRecords = context.records;
        }
      } catch (error) {
        if (log && typeof log.warn === "function") log.warn("[memory-book] pet affect context skipped: " + errorMessage(error));
      }
    }
    if (signal && signal.aborted) return undefined;
    const blocks = [];
    if (memories.length > 0 || episodes.length > 0) blocks.push(formatPetEvidence(memories, episodes, recallBudget));
    const affectBlock = formatPetAffectContext(memories, affectRecords, recallBudget, { owner: petOwner });
    if (affectBlock !== "") blocks.push(affectBlock);
    if (blocks.length === 0) return undefined;
    return { ...req.prepared, userText: blocks.join("\n\n") + "\n\n" + req.prepared.userText };
  }

  async function capture(turn) {
    if (!turn || typeof turn !== "object") return;
    const petId = typeof turn.petId === "string" ? turn.petId.trim() : "";
    if (petId === "") return;
    const recorded = await core.recordEpisode({
      petId,
      userText: turn.userText,
      replyText: turn.replyText,
      ts: turn.ts,
      ...(turn.action !== undefined ? { action: turn.action } : {}),
      ...(turn.image !== undefined ? { image: turn.image } : {}),
    });
    if (recorded && recorded.skipped) return;
    // When dsh-companion generated this turn, it owns semantic extraction and
    // affect through its own memory tools / whisper capture. The pet adapter
    // still records the episode above, but must not extract the same words a
    // second time into a different scope (for example pet:main vs user).
    if (turn.companionManagedMemory === true) return;
    const userText = typeof turn.userText === "string" ? turn.userText : "";
    const explicit = extractExplicitMemory(userText);
    const baseSource = { petId, turnTs: turn.ts, quote: clip(userText, 500) };
    if (explicit !== null) {
      await rememberSafely({
        text: explicit,
        kind: "note",
        scope: "pet:" + petId,
        importance: 4,
        pinned: true,
        status: "active",
        source: baseSource,
      });
      return;
    }
    for (const candidate of extractCandidateMemories(userText)) {
      await rememberSafely({
        text: candidate.text,
        kind: candidate.kind,
        scope: "pet:" + petId,
        importance: 2,
        pinned: false,
        status: "candidate",
        source: baseSource,
      });
    }
  }

  return { id, name, timeoutMs, recall, capture };
}

export async function previewPetRecall(core, petId, query, options = {}) {
  if (!core) throw new TypeError("previewPetRecall requires a Memory Core");
  const recallBudget = normalizeRecallBudget(options.recallBudget);
  const provider = createPetMemoryProvider({ core, recallBudget });
  const normalizedPetId = typeof petId === "string" ? petId.trim() : "";
  const prepared = { system: "", history: [], userText: typeof query === "string" ? query.slice(0, 500) : "" };
  const result = normalizedPetId === "" ? undefined : await provider.recall({ petId: normalizedPetId, userText: prepared.userText, prepared }, new AbortController().signal);
  const suffix = "\n\n" + prepared.userText;
  const text = result && result.userText.endsWith(suffix) ? result.userText.slice(0, -suffix.length) : (result ? result.userText : "");
  const exclusions = await core.getExclusions();
  return {
    petId: normalizedPetId,
    owner: normalizedPetId === "" ? null : ownerForPet(normalizedPetId),
    query: prepared.userText,
    enabled: recallBudget.affectLimit > 0,
    paused: normalizedPetId !== "" && (exclusions.pets.includes("*") || exclusions.pets.includes(normalizedPetId)),
    affectLimit: recallBudget.affectLimit,
    maxAffectChars: recallBudget.maxAffectChars,
    hasContent: result !== undefined,
    text,
  };
}
