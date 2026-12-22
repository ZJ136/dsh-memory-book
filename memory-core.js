/**
 * Memory Book's shared long-term memory core.
 *
 * Entries are curated memories; episodes are source-linked pet conversation
 * turns. Both live in one local JSON file owned by this plugin. The raw DSH
 * session logs remain the authoritative source, and every entry can point
 * back to a session/event or pet turn.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const MEMORY_KINDS = ["fact", "preference", "relation", "event", "promise", "note"];
export const MEMORY_STATUSES = ["active", "candidate", "archived"];
export const MEMORY_SCOPES_DEFAULT = "user";
const MAX_EPISODES = 1000;

export class MemoryCoreError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "MemoryCoreError";
    this.code = code || "MEMORY_ERROR";
  }
}

export function normalizeMemoryText(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function clipString(value, max) {
  const text = normalizeMemoryText(String(value ?? ""));
  if (text.length <= max) return text;
  return text.slice(0, max - 1) + "…";
}

function normalizeScope(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback || MEMORY_SCOPES_DEFAULT;
  if (typeof value !== "string") throw new MemoryCoreError("scope must be a string", "INVALID_SCOPE");
  const scope = value.trim();
  if (!/^(user|global|(?:pet|workspace):[^\s]{1,100})$/.test(scope)) {
    throw new MemoryCoreError("scope must be user, global, pet:<id>, or workspace:<id>", "INVALID_SCOPE");
  }
  return scope;
}

function normalizeKind(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback || "fact";
  if (typeof value !== "string" || !MEMORY_KINDS.includes(value)) {
    throw new MemoryCoreError("kind must be one of " + MEMORY_KINDS.join(", "), "INVALID_KIND");
  }
  return value;
}

function normalizeStatus(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback || "active";
  if (typeof value !== "string" || !MEMORY_STATUSES.includes(value)) {
    throw new MemoryCoreError("status must be one of " + MEMORY_STATUSES.join(", "), "INVALID_STATUS");
  }
  return value;
}

function normalizeImportance(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback || 3;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new MemoryCoreError("importance must be a number from 1 to 5", "INVALID_IMPORTANCE");
  return Math.max(1, Math.min(5, Math.round(number)));
}

function normalizeTags(value) {
  if (value === undefined || value === null) return [];
  const source = Array.isArray(value) ? value : [value];
  const seen = new Set();
  const result = [];
  for (const item of source) {
    if (typeof item !== "string") continue;
    const tag = item.trim().replace(/\s+/g, " ").slice(0, 30);
    const key = tag.toLowerCase();
    if (tag !== "" && !seen.has(key)) { seen.add(key); result.push(tag); }
    if (result.length >= 12) break;
  }
  return result;
}

function cleanSource(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = {};
  if (typeof value.sessionId === "string" && value.sessionId.trim() !== "") source.sessionId = value.sessionId.trim().slice(0, 200);
  if (Number.isInteger(value.eventSeq)) source.eventSeq = value.eventSeq;
  if (typeof value.petId === "string" && value.petId.trim() !== "") source.petId = value.petId.trim().slice(0, 100);
  if (Number.isFinite(value.turnTs)) source.turnTs = Math.trunc(value.turnTs);
  if (typeof value.quote === "string" && value.quote.trim() !== "") source.quote = clipString(value.quote, 500);
  if (typeof value.note === "string" && value.note.trim() !== "") source.note = value.note.trim().slice(0, 300);
  return Object.keys(source).length > 0 ? source : null;
}

function sourceKey(source) {
  return JSON.stringify([source.sessionId || "", source.eventSeq ?? "", source.petId || "", source.turnTs ?? "", source.quote || "", source.note || ""]);
}

function mergeSources(existing, additions) {
  const result = Array.isArray(existing) ? existing.slice() : [];
  const seen = new Set(result.map(sourceKey));
  for (const source of additions) {
    if (!source) continue;
    const key = sourceKey(source);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(source);
    if (result.length >= 12) break;
  }
  return result;
}

function normalizeKey(text) {
  return normalizeMemoryText(text).replace(/\s+/g, " ").toLowerCase();
}

function clipTextForEpisode(value, max) {
  const text = normalizeMemoryText(String(value ?? ""));
  if (text.length <= max) return text;
  return text.slice(0, max - 1) + "…";
}

function toPublicEntry(entry) {
  return structuredClone(entry);
}

export function tokenizeMemoryQuery(query) {
  return tokensOf(query);
}

function tokensOf(query) {
  const normalized = normalizeKey(query);
  if (normalized === "") return [];
  const tokens = new Set();
  const cjkStop = new Set(["的", "了", "我", "你", "他", "她", "它", "们", "是", "在", "有", "和", "就", "都", "也", "很", "吗", "呢", "啊", "吧"]);
  const runs = normalized.match(/[\p{L}\p{N}_]+/gu) || [];
  for (const run of runs) {
    tokens.add(run);
    if (/[\u3400-\u9fff]/.test(run)) {
      if (run.length > 2) {
        for (let i = 0; i < run.length - 1; i += 1) tokens.add(run.slice(i, i + 2));
      }
      for (const character of run) {
        if (!cjkStop.has(character)) tokens.add(character);
      }
    }
  }
  return [...tokens].filter((token) => token.length > 0);
}

function entrySearchText(entry) {
  return (entry.text + " " + (entry.tags || []).join(" ") + " " + entry.kind + " " + entry.scope).toLowerCase();
}

function scoreText(haystack, query, tokens, recency, importance, pinned) {
  const needle = normalizeKey(query);
  let score = 0;
  if (needle !== "" && haystack.includes(needle)) score += 24;
  let hits = 0;
  for (const token of tokens) if (haystack.includes(token)) hits += 1;
  if (hits > 0) score += hits * 2.5 + Math.min(1, hits / Math.max(1, tokens.length)) * 8;
  if (score === 0) return 0;
  if (pinned) score += 6;
  score += importance * 0.4;
  if (Number.isFinite(recency)) score += Math.max(0, 1 - recency / 90) * 1.2;
  return score;
}

function compareDefault(a, b) {
  if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
  if ((b.importance || 0) !== (a.importance || 0)) return (b.importance || 0) - (a.importance || 0);
  return (b.updatedAt || 0) - (a.updatedAt || 0);
}

function episodeText(episode) {
  return ("用户：" + episode.userText + "\n宠物：" + episode.replyText).toLowerCase();
}

function episodeRecency(episode, now) {
  return (now - (episode.ts || 0)) / 86400000;
}

export function extractExplicitMemory(text) {
  const source = normalizeMemoryText(text);
  if (source === "") return null;
  let match = source.match(/^(?:请|麻烦)?(?:你)?(?:帮我)?记住(?:一下)?[\s：:，,]*([^了吗吧没呀啊].+)$/s);
  if (!match) match = source.match(/^(?:please\s+)?remember(?:\s+that)?\s*[：:,]?\s*(.+)$/is);
  if (!match) return null;
  const memory = normalizeMemoryText(match[1]).replace(/^[：:，,\s]+/, "");
  if (memory === "" || /^(?:了|吗|吧|没)/.test(memory)) return null;
  return clipString(memory, 1000);
}

function candidateValue(raw) {
  let value = String(raw || "").trim().replace(/^["“”'‘’「」『』]+|["“”'‘’「」『』]+$/g, "");
  value = value.replace(/[，,。.!！?？;；]+$/g, "").trim();
  if (value === "" || value.length > 80) return "";
  if (/[?？]$/.test(String(raw || "").trim())) return "";
  if (/(?:什么|哪|谁|怎么|多少|吗|呢)/.test(value)) return "";
  return value;
}

/**
 * Conservative, explainable candidate extraction. These candidates are not
 * used for recall until the user confirms them in the Memory Book dialog.
 */
export function extractCandidateMemories(text) {
  const source = normalizeMemoryText(text);
  if (source === "") return [];
  const found = [];
  const seen = new Set();
  const add = (candidateText, kind) => {
    const value = normalizeMemoryText(candidateText);
    if (value === "") return;
    const key = kind + "|" + value.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ text: value.slice(0, 300), kind });
  };
  const sentences = source.split(/[。！!？?\n]+/).map((part) => part.trim()).filter(Boolean);
  for (const sentence of sentences) {
    if (/[?？]$/.test(sentence)) continue;
    let m = sentence.match(/我(?:很|特别|非常)?不(?:太)?喜欢([^，。！？；\n]{1,40})/);
    if (m) { const v = candidateValue(m[1]); if (v) add("用户不喜欢" + v, "preference"); continue; }
    m = sentence.match(/我(?:很|特别|非常|最)?喜欢([^，。！？；\n]{1,40})/);
    if (m) { const v = candidateValue(m[1]); if (v) add("用户喜欢" + v, "preference"); continue; }
    m = sentence.match(/我的名字(?:是|叫)([^，。！？；\n]{1,30})/);
    if (m) { const v = candidateValue(m[1]); if (v) add("用户的名字是" + v, "fact"); continue; }
    m = sentence.match(/我(?:现在)?住在([^，。！？；\n]{1,40})/);
    if (m) { const v = candidateValue(m[1]); if (v) add("用户住在" + v, "fact"); continue; }
    m = sentence.match(/我的生日(?:是|在)([^，。！？；\n]{1,40})/);
    if (m) { const v = candidateValue(m[1]); if (v) add("用户的生日是" + v, "event"); continue; }
    m = sentence.match(/我(?:养了?|有一只)([^，。！？；\n]{1,30})/);
    if (m) { const v = candidateValue(m[1]); if (v) add("用户养了" + v, "relation"); continue; }
    m = sentence.match(/\bI (?:really |also )?(?:like|love) ([^.!?\n]{1,60})/i);
    if (m) { const v = candidateValue(m[1]); if (v) add("User likes " + v, "preference"); continue; }
    m = sentence.match(/\bI (?:really )?(?:don't|do not) like ([^.!?\n]{1,60})/i);
    if (m) { const v = candidateValue(m[1]); if (v) add("User does not like " + v, "preference"); continue; }
    m = sentence.match(/\bI live in ([^.!?\n]{1,60})/i);
    if (m) { const v = candidateValue(m[1]); if (v) add("User lives in " + v, "fact"); continue; }
    m = sentence.match(/\bMy name is ([^.!?\n]{1,40})/i);
    if (m) { const v = candidateValue(m[1]); if (v) add("User's name is " + v, "fact"); continue; }
  }
  return found;
}

export function createMemoryCore(options) {
  const opts = options || {};
  if (!opts.filePath) throw new Error("createMemoryCore requires filePath");
  const filePath = opts.filePath;
  const now = typeof opts.now === "function" ? opts.now : Date.now;
  const log = opts.log || null;
  const trashRetentionDays = Number.isFinite(opts.trashRetentionDays) ? Math.max(1, Math.min(3650, Math.floor(opts.trashRetentionDays))) : 30;
  const trashRetentionMs = trashRetentionDays * 24 * 60 * 60 * 1000;

  let state = null;
  let chain = Promise.resolve();

  function serial(fn) {
    const run = chain.then(fn, fn);
    chain = run.then(() => undefined, () => undefined);
    return run;
  }

  function emptyState() {
    const timestamp = now();
    return { version: 1, createdAt: timestamp, updatedAt: timestamp, entries: [], episodes: [], exclusions: { sessions: [], pets: [] }, trash: [] };
  }

  function sanitizeLoaded(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("memory store root is not an object");
    const next = emptyState();
    if (typeof parsed.createdAt === "number") next.createdAt = parsed.createdAt;
    if (typeof parsed.updatedAt === "number") next.updatedAt = parsed.updatedAt;
    const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
    next.entries = entries.filter((entry) => entry && typeof entry === "object" && typeof entry.id === "string" && typeof entry.text === "string").map((entry) => ({
      id: entry.id,
      text: normalizeMemoryText(entry.text),
      kind: MEMORY_KINDS.includes(entry.kind) ? entry.kind : "fact",
      scope: typeof entry.scope === "string" ? entry.scope : "user",
      tags: normalizeTags(entry.tags),
      importance: normalizeImportance(entry.importance, 3),
      pinned: entry.pinned === true,
      status: MEMORY_STATUSES.includes(entry.status) ? entry.status : "active",
      sources: Array.isArray(entry.sources) ? entry.sources.filter((item) => item && typeof item === "object").slice(0, 12) : [],
      createdAt: Number.isFinite(entry.createdAt) ? entry.createdAt : now(),
      updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : now(),
      lastConfirmedAt: Number.isFinite(entry.lastConfirmedAt) ? entry.lastConfirmedAt : null,
    }));
    const episodes = Array.isArray(parsed.episodes) ? parsed.episodes : [];
    next.episodes = episodes.filter((episode) => episode && typeof episode === "object" && typeof episode.id === "string" && typeof episode.petId === "string").map((episode) => ({
      id: episode.id,
      petId: episode.petId,
      scope: typeof episode.scope === "string" ? episode.scope : "pet:" + episode.petId,
      userText: typeof episode.userText === "string" ? episode.userText : "",
      replyText: typeof episode.replyText === "string" ? episode.replyText : "",
      ts: Number.isFinite(episode.ts) ? episode.ts : now(),
      ...(typeof episode.action === "string" ? { action: episode.action } : {}),
      ...(typeof episode.image === "string" ? { image: episode.image } : {}),
      createdAt: Number.isFinite(episode.createdAt) ? episode.createdAt : now(),
    }));
    const rawExclusions = parsed.exclusions && typeof parsed.exclusions === "object" && !Array.isArray(parsed.exclusions) ? parsed.exclusions : {};
    next.exclusions = {
      sessions: Array.isArray(rawExclusions.sessions) ? [...new Set(rawExclusions.sessions.filter((item) => typeof item === "string" && item.trim() !== "").map((item) => item.trim().slice(0, 200)))] : [],
      pets: Array.isArray(rawExclusions.pets) ? [...new Set(rawExclusions.pets.filter((item) => typeof item === "string" && item.trim() !== "").map((item) => item.trim().slice(0, 100)))] : [],
    };
    const trash = Array.isArray(parsed.trash) ? parsed.trash : [];
    next.trash = trash
      .filter((item) => item && typeof item === "object" && (item.kind === "entry" || item.kind === "episode") && item.item && typeof item.item === "object" && typeof item.item.id === "string")
      .map((item) => ({
        kind: item.kind,
        item: structuredClone(item.item),
        deletedAt: Number.isFinite(item.deletedAt) ? item.deletedAt : now(),
        expiresAt: Number.isFinite(item.expiresAt) ? item.expiresAt : now() + trashRetentionMs,
      }))
      .slice(-500);
    return next;
  }

  async function ensureLoaded() {
    if (state !== null) return;
    try {
      const raw = await fs.readFile(filePath, "utf8");
      let parsed;
      try { parsed = JSON.parse(raw); } catch (parseError) {
        const backup = filePath + ".corrupt-" + Date.now();
        try { await fs.rename(filePath, backup); } catch { /* keep going with empty state */ }
        if (log && typeof log.warn === "function") log.warn("[memory-book] memory store could not be parsed; moved to " + backup);
        state = emptyState();
        return;
      }
      state = sanitizeLoaded(parsed);
    } catch (error) {
      if (error && error.code === "ENOENT") { state = emptyState(); return; }
      throw error;
    }
  }

  async function persist() {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const data = JSON.stringify(state, null, 2);
    const temp = filePath + "." + process.pid + "." + Date.now() + ".tmp";
    await fs.writeFile(temp, data, "utf8");
    try {
      await fs.rename(temp, filePath);
    } catch (renameError) {
      // Windows can reject replacing an existing file in a few antivirus/ACL
      // configurations; a direct write is still safer than losing the update.
      await fs.writeFile(filePath, data, "utf8");
      try { await fs.rm(temp, { force: true }); } catch { /* best effort */ }
    }
  }

  function findEntry(id) {
    return state.entries.find((entry) => entry.id === id) || null;
  }

  function isPetExcluded(petId) {
    return typeof petId === "string" && (state.exclusions.pets.includes(petId) || state.exclusions.pets.includes("*"));
  }

  function isEntryExcluded(entry) {
    if (!entry) return false;
    if (typeof entry.scope === "string" && entry.scope.startsWith("pet:") && isPetExcluded(entry.scope.slice(4))) return true;
    const sources = Array.isArray(entry.sources) ? entry.sources : [];
    if (sources.length === 0) return false;
    return sources.every((source) => (
      (source && typeof source.sessionId === "string" && state.exclusions.sessions.includes(source.sessionId))
      || (source && typeof source.petId === "string" && isPetExcluded(source.petId))
    ));
  }

  function visibleEntries(entries) {
    return entries.filter((entry) => !isEntryExcluded(entry));
  }

  async function remember(input) {
    return serial(async () => {
      await ensureLoaded();
      if (!input || typeof input !== "object") throw new MemoryCoreError("memory input must be an object", "INVALID_INPUT");
      const text = normalizeMemoryText(input.text);
      if (text === "") throw new MemoryCoreError("memory text must not be empty", "INVALID_TEXT");
      if (text.length > 2000) throw new MemoryCoreError("memory text must be 2000 characters or fewer", "INVALID_TEXT");
      const scope = normalizeScope(input.scope, "user");
      const kind = normalizeKind(input.kind, "fact");
      const tags = normalizeTags(input.tags);
      const importance = normalizeImportance(input.importance, 3);
      const pinned = input.pinned === true;
      const status = input.status === "candidate" ? "candidate" : "active";
      const source = cleanSource(input.source);
      const scopePet = scope.startsWith("pet:") ? scope.slice(4) : "";
      let excludedReason = "";
      if (source && typeof source.sessionId === "string" && state.exclusions.sessions.includes(source.sessionId)) excludedReason = "excluded_session";
      else if ((source && typeof source.petId === "string" && isPetExcluded(source.petId)) || (scopePet !== "" && isPetExcluded(scopePet))) excludedReason = "excluded_pet";
      if (excludedReason !== "") return { entry: null, created: false, skipped: true, reason: excludedReason };
      const timestamp = now();
      const key = normalizeKey(text);
      const existing = state.entries.find((entry) => (entry.status === "active" || entry.status === "candidate") && entry.scope === scope && normalizeKey(entry.text) === key);
      if (existing) {
        existing.text = text;
        if (input.kind !== undefined) existing.kind = kind;
        existing.tags = normalizeTags([...(existing.tags || []), ...tags]);
        existing.importance = Math.max(existing.importance || 1, importance);
        existing.pinned = existing.pinned === true || pinned;
        if (status === "active") {
          existing.status = "active";
          existing.lastConfirmedAt = timestamp;
        }
        existing.updatedAt = timestamp;
        existing.sources = mergeSources(existing.sources, source ? [source] : []);
        state.updatedAt = timestamp;
        await persist();
        return { entry: toPublicEntry(existing), created: false };
      }
      const entry = {
        id: "mem_" + randomUUID(),
        text,
        kind,
        scope,
        tags,
        importance,
        pinned,
        status,
        sources: source ? [source] : [],
        createdAt: timestamp,
        updatedAt: timestamp,
        lastConfirmedAt: status === "active" ? timestamp : null,
      };
      state.entries.push(entry);
      state.updatedAt = timestamp;
      await persist();
      return { entry: toPublicEntry(entry), created: true };
    });
  }

  async function update(id, patch) {
    return serial(async () => {
      await ensureLoaded();
      if (typeof id !== "string" || id === "") throw new MemoryCoreError("memory id is required", "INVALID_ID");
      const entry = findEntry(id);
      if (!entry) throw new MemoryCoreError("memory not found: " + id, "NOT_FOUND");
      if (!patch || typeof patch !== "object") throw new MemoryCoreError("patch must be an object", "INVALID_INPUT");
      if (patch.text !== undefined) {
        const text = normalizeMemoryText(patch.text);
        if (text === "" || text.length > 2000) throw new MemoryCoreError("memory text must be 1-2000 characters", "INVALID_TEXT");
        entry.text = text;
      }
      if (patch.kind !== undefined) entry.kind = normalizeKind(patch.kind);
      if (patch.scope !== undefined) entry.scope = normalizeScope(patch.scope, entry.scope);
      if (patch.tags !== undefined) entry.tags = normalizeTags(patch.tags);
      if (patch.importance !== undefined) entry.importance = normalizeImportance(patch.importance, entry.importance);
      if (patch.pinned !== undefined) entry.pinned = patch.pinned === true;
      if (patch.status !== undefined) {
        const previous = entry.status;
        entry.status = normalizeStatus(patch.status, entry.status);
        if (entry.status === "active" && previous !== "active") entry.lastConfirmedAt = now();
      }
      if (patch.source !== undefined) entry.sources = mergeSources(entry.sources, [cleanSource(patch.source)].filter(Boolean));
      entry.updatedAt = now();
      state.updatedAt = entry.updatedAt;
      await persist();
      return toPublicEntry(entry);
    });
  }

  async function forget(id) {
    return serial(async () => {
      await ensureLoaded();
      const index = state.entries.findIndex((entry) => entry.id === id);
      if (index < 0) return null;
      const [removed] = state.entries.splice(index, 1);
      const timestamp = now();
      state.trash.push({ kind: "entry", item: removed, deletedAt: timestamp, expiresAt: timestamp + trashRetentionMs });
      state.trash = state.trash.slice(-500);
      state.updatedAt = timestamp;
      await persist();
      return toPublicEntry(removed);
    });
  }

  async function get(id) {
    return serial(async () => {
      await ensureLoaded();
      const entry = findEntry(id);
      return entry ? toPublicEntry(entry) : null;
    });
  }

  async function forgetEpisode(id) {
    return serial(async () => {
      await ensureLoaded();
      const index = state.episodes.findIndex((episode) => episode.id === id);
      if (index < 0) return null;
      const [removed] = state.episodes.splice(index, 1);
      const timestamp = now();
      state.trash.push({ kind: "episode", item: removed, deletedAt: timestamp, expiresAt: timestamp + trashRetentionMs });
      state.trash = state.trash.slice(-500);
      state.updatedAt = timestamp;
      await persist();
      return structuredClone(removed);
    });
  }

  async function listTrash(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const limit = Number.isInteger(opt.limit) ? Math.max(1, Math.min(200, opt.limit)) : 50;
      const timestamp = now();
      return state.trash
        .slice()
        .sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0))
        .slice(0, limit)
        .map((item) => ({ ...structuredClone(item), expired: (item.expiresAt || 0) <= timestamp }));
    });
  }

  async function restore(id) {
    return serial(async () => {
      await ensureLoaded();
      if (typeof id !== "string" || id === "") throw new MemoryCoreError("memory id is required", "INVALID_ID");
      const index = state.trash.findIndex((record) => record.item && record.item.id === id);
      if (index < 0) return null;
      const record = state.trash[index];
      const item = record.item;
      const timestamp = now();
      if (record.kind === "entry") {
        const existing = state.entries.find((entry) => entry.id === id);
        if (existing) {
          state.trash.splice(index, 1);
          state.updatedAt = timestamp;
          await persist();
          return { kind: "entry", item: toPublicEntry(existing), restored: false, reason: "already-present" };
        }
        const duplicate = state.entries.find((entry) => entry.id !== id && entry.scope === item.scope && (entry.status === "active" || entry.status === "candidate") && normalizeKey(entry.text) === normalizeKey(item.text));
        if (duplicate) {
          duplicate.tags = normalizeTags([...(duplicate.tags || []), ...(item.tags || [])]);
          duplicate.importance = Math.max(duplicate.importance || 1, item.importance || 1);
          duplicate.pinned = duplicate.pinned === true || item.pinned === true;
          duplicate.sources = mergeSources(duplicate.sources, Array.isArray(item.sources) ? item.sources : []);
          if (item.status === "active") { duplicate.status = "active"; duplicate.lastConfirmedAt = timestamp; }
          duplicate.updatedAt = timestamp;
          state.trash.splice(index, 1);
          state.updatedAt = timestamp;
          await persist();
          return { kind: "entry", item: toPublicEntry(duplicate), restored: false, merged: true };
        }
        state.trash.splice(index, 1);
        state.entries.push(item);
        state.updatedAt = timestamp;
        await persist();
        return { kind: "entry", item: toPublicEntry(item), restored: true };
      }
      if (record.kind === "episode") {
        const existing = state.episodes.find((episode) => episode.id === id || (episode.petId === item.petId && episode.ts === item.ts));
        if (existing) {
          state.trash.splice(index, 1);
          state.updatedAt = timestamp;
          await persist();
          return { kind: "episode", item: structuredClone(existing), restored: false, reason: "already-present" };
        }
        state.trash.splice(index, 1);
        state.episodes.push(item);
        state.updatedAt = timestamp;
        await persist();
        return { kind: "episode", item: structuredClone(item), restored: true };
      }
      return null;
    });
  }

  async function purgeTrash(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const timestamp = now();
      let removed = 0;
      if (opt.all === true) {
        removed = state.trash.length;
        state.trash = [];
      } else if (opt.expiredOnly === true) {
        const before = state.trash.length;
        state.trash = state.trash.filter((record) => (record.expiresAt || 0) > timestamp);
        removed = before - state.trash.length;
      } else {
        throw new MemoryCoreError("purgeTrash requires all:true or expiredOnly:true", "INVALID_INPUT");
      }
      state.updatedAt = timestamp;
      await persist();
      return { removed, remaining: state.trash.length };
    });
  }

  function filterEntries(entries, options) {
    const opt = options || {};
    const scopes = Array.isArray(opt.scopes) ? opt.scopes.map((item) => normalizeScope(item, "user")) : null;
    const singleScope = opt.scope === undefined ? null : normalizeScope(opt.scope, "user");
    const kinds = Array.isArray(opt.kinds) ? opt.kinds.map((item) => normalizeKind(item)) : null;
    const statuses = Array.isArray(opt.statuses) ? opt.statuses.map((item) => normalizeStatus(item)) : null;
    return entries.filter((entry) => {
      if (scopes && !scopes.includes(entry.scope)) return false;
      if (singleScope && entry.scope !== singleScope) return false;
      if (kinds && !kinds.includes(entry.kind)) return false;
      if (statuses && !statuses.includes(entry.status)) return false;
      if (opt.includeArchived === false && entry.status === "archived") return false;
      return true;
    });
  }

  async function list(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const query = typeof opt.query === "string" ? opt.query : "";
      let entries = visibleEntries(filterEntries(state.entries, opt));
      const timestamp = now();
      const tokens = tokensOf(query);
      if (query.trim() !== "") {
        entries = entries.map((entry) => ({
          entry,
          score: scoreText(entrySearchText(entry), query, tokens, (timestamp - (entry.updatedAt || 0)) / 86400000, entry.importance || 3, entry.pinned === true),
        })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || compareDefault(a.entry, b.entry)).map((item) => item.entry);
      } else {
        entries = entries.slice().sort(compareDefault);
      }
      const limit = Number.isInteger(opt.limit) ? Math.max(1, Math.min(500, opt.limit)) : 200;
      return entries.slice(0, limit).map(toPublicEntry);
    });
  }

  async function search(options) {
    const opt = options || {};
    const query = typeof opt.query === "string" ? opt.query : "";
    const entries = await list({
      query,
      ...(opt.scope !== undefined ? { scope: opt.scope } : {}),
      ...(opt.scopes !== undefined ? { scopes: opt.scopes } : {}),
      ...(opt.kinds !== undefined ? { kinds: opt.kinds } : {}),
      statuses: opt.includeCandidates === true ? ["active", "candidate"] : ["active"],
      limit: opt.limit || 10,
    });
    if (query.trim() === "") return entries.sort(compareDefault);
    return entries;
  }

  function recallReasons(entry, query, tokens, timestamp) {
    const reasons = [];
    const haystack = entrySearchText(entry);
    const needle = normalizeKey(query);
    if (needle !== "" && haystack.includes(needle)) reasons.push("exact phrase");
    const matched = tokens.filter((token) => haystack.includes(token));
    if (matched.length > 0) reasons.push("matched: " + matched.slice(0, 8).join(", "));
    if (entry.pinned) reasons.push("pinned");
    reasons.push("importance " + (entry.importance || 3));
    const days = Math.max(0, (timestamp - (entry.updatedAt || 0)) / 86400000);
    if (days < 1) reasons.push("updated today");
    else if (days <= 90) reasons.push("updated " + Math.floor(days) + "d ago");
    return reasons;
  }

  async function recallDetailed(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const query = typeof opt.query === "string" ? opt.query : "";
      const limit = Number.isInteger(opt.limit) ? Math.max(1, Math.min(20, opt.limit)) : 5;
      const includePinned = opt.includePinned !== false;
      const entries = visibleEntries(filterEntries(state.entries, { scopes: opt.scopes, scope: opt.scope, kinds: opt.kinds, statuses: ["active"] }));
      const timestamp = now();
      const tokens = tokensOf(query);
      const scored = entries.map((entry) => ({
        entry,
        score: query.trim() === "" ? 0 : scoreText(entrySearchText(entry), query, tokens, (timestamp - (entry.updatedAt || 0)) / 86400000, entry.importance || 3, entry.pinned === true),
        reasons: recallReasons(entry, query, tokens, timestamp),
      })).filter((item) => query.trim() === "" || item.score > 0);
      scored.sort((a, b) => (query.trim() === "" ? compareDefault(a.entry, b.entry) : (b.score - a.score || compareDefault(a.entry, b.entry))));
      const byId = new Map(scored.map((item) => [item.entry.id, item]));
      const chosen = [];
      const seen = new Set();
      const push = (item) => { if (item && chosen.length < limit && !seen.has(item.entry.id)) { seen.add(item.entry.id); chosen.push(item); } };
      if (includePinned) {
        const pinned = entries.filter((entry) => entry.pinned === true).sort(compareDefault).slice(0, Math.min(2, limit));
        for (const entry of pinned) push(byId.get(entry.id) || { entry, score: 0, reasons: recallReasons(entry, query, tokens, timestamp) });
      }
      if (query.trim() === "" && includePinned) {
        for (const item of scored) push(item);
      } else {
        for (const item of scored) push(item);
      }
      return chosen.map((item) => ({ entry: toPublicEntry(item.entry), score: Math.round(item.score * 100) / 100, reasons: item.reasons }));
    });
  }

  async function recall(options) {
    const detailed = await recallDetailed(options);
    return detailed.map((item) => item.entry);
  }

  async function stats() {
    return serial(async () => {
      await ensureLoaded();
      const entries = visibleEntries(state.entries);
      const episodes = state.episodes.filter((episode) => !isPetExcluded(episode.petId));
      const timestamp = now();
      const result = { total: entries.length, active: 0, candidate: 0, archived: 0, pinned: 0, episodes: episodes.length, hiddenByExclusion: state.entries.length - entries.length, hiddenEpisodes: state.episodes.length - episodes.length, trash: state.trash.length, trashEntries: state.trash.filter((record) => record.kind === "entry").length, trashEpisodes: state.trash.filter((record) => record.kind === "episode").length, trashExpired: state.trash.filter((record) => (record.expiresAt || 0) <= timestamp).length };
      for (const entry of entries) {
        result[entry.status] = (result[entry.status] || 0) + 1;
        if (entry.status === "active" && entry.pinned) result.pinned += 1;
      }
      return result;
    });
  }

  async function recordEpisode(turn) {
    return serial(async () => {
      await ensureLoaded();
      if (!turn || typeof turn !== "object") throw new MemoryCoreError("episode turn must be an object", "INVALID_INPUT");
      const petId = typeof turn.petId === "string" ? turn.petId.trim().slice(0, 100) : "";
      if (petId === "") throw new MemoryCoreError("episode petId is required", "INVALID_PET");
      if (isPetExcluded(petId)) return { episode: null, created: false, skipped: true, reason: "excluded_pet" };
      const timestamp = Number.isFinite(turn.ts) ? Math.trunc(turn.ts) : now();
      const existing = state.episodes.find((episode) => episode.petId === petId && episode.ts === timestamp);
      if (existing) return { episode: structuredClone(existing), created: false };
      const episode = {
        id: "ep_" + randomUUID(),
        petId,
        scope: "pet:" + petId,
        userText: clipTextForEpisode(turn.userText, 4000),
        replyText: clipTextForEpisode(turn.replyText, 4000),
        ts: timestamp,
        ...(typeof turn.action === "string" && turn.action !== "" ? { action: turn.action.slice(0, 100) } : {}),
        ...(typeof turn.image === "string" && turn.image !== "" ? { image: turn.image.slice(0, 200) } : {}),
        createdAt: now(),
      };
      state.episodes.push(episode);
      if (state.episodes.length > MAX_EPISODES) {
        state.episodes.sort((a, b) => (a.ts || 0) - (b.ts || 0));
        state.episodes.splice(0, state.episodes.length - MAX_EPISODES);
      }
      state.updatedAt = now();
      await persist();
      return { episode: structuredClone(episode), created: true };
    });
  }

  async function listEpisodes(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const limit = Number.isInteger(opt.limit) ? Math.max(1, Math.min(100, opt.limit)) : 20;
      let episodes = state.episodes.filter((episode) => !isPetExcluded(episode.petId));
      if (typeof opt.petId === "string" && opt.petId !== "") episodes = episodes.filter((episode) => episode.petId === opt.petId);
      episodes.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      return episodes.slice(0, limit).map((episode) => structuredClone(episode));
    });
  }

  async function searchEpisodes(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const query = typeof opt.query === "string" ? opt.query : "";
      const limit = Number.isInteger(opt.limit) ? Math.max(1, Math.min(20, opt.limit)) : 3;
      if (query.trim() === "") return [];
      let episodes = state.episodes.filter((episode) => !isPetExcluded(episode.petId));
      if (typeof opt.petId === "string" && opt.petId !== "") episodes = episodes.filter((episode) => episode.petId === opt.petId);
      const tokens = tokensOf(query);
      const timestamp = now();
      return episodes.map((episode) => ({
        episode,
        score: scoreText(episodeText(episode), query, tokens, episodeRecency(episode, timestamp), 3, false),
      })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || (b.episode.ts || 0) - (a.episode.ts || 0)).slice(0, limit).map((item) => structuredClone(item.episode));
    });
  }

  async function bulkReviewCandidates(decision) {
    return serial(async () => {
      await ensureLoaded();
      if (decision !== "confirm" && decision !== "ignore") throw new MemoryCoreError("decision must be confirm or ignore", "INVALID_DECISION");
      const timestamp = now();
      const candidates = state.entries.filter((entry) => entry.status === "candidate" && !isEntryExcluded(entry));
      if (candidates.length === 0) return { decision, count: 0 };
      if (decision === "confirm") {
        for (const entry of candidates) {
          entry.status = "active";
          entry.lastConfirmedAt = timestamp;
          entry.updatedAt = timestamp;
        }
      } else {
        const ids = new Set(candidates.map((entry) => entry.id));
        for (const entry of candidates) state.trash.push({ kind: "entry", item: entry, deletedAt: timestamp, expiresAt: timestamp + trashRetentionMs });
        state.entries = state.entries.filter((entry) => !ids.has(entry.id));
        state.trash = state.trash.slice(-500);
      }
      state.updatedAt = timestamp;
      await persist();
      return { decision, count: candidates.length };
    });
  }

  async function writeSnapshot(label) {
    const directory = path.join(path.dirname(filePath), path.basename(filePath, path.extname(filePath)) + "-snapshots");
    await fs.mkdir(directory, { recursive: true });
    const stamp = new Date(now()).toISOString().replace(/[:.]/g, "-");
    const safeLabel = String(label || "snapshot").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "snapshot";
    const target = path.join(directory, "memories-" + stamp + "-" + safeLabel + ".json");
    await fs.writeFile(target, JSON.stringify(state, null, 2), "utf8");
    try {
      const files = (await fs.readdir(directory)).filter((name) => name.startsWith("memories-") && name.endsWith(".json")).sort();
      for (const name of files.slice(0, Math.max(0, files.length - 20))) await fs.rm(path.join(directory, name), { force: true });
    } catch { /* snapshot retention is best-effort */ }
    return target;
  }

  async function createSnapshot(label) {
    return serial(async () => {
      await ensureLoaded();
      return { path: await writeSnapshot(label || "snapshot"), createdAt: now() };
    });
  }

  async function exportData(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const data = {
        format: "memory-book-export",
        formatVersion: 1,
        exportedAt: new Date(now()).toISOString(),
        entries: state.entries.map(toPublicEntry),
        episodes: structuredClone(state.episodes),
        exclusions: { sessions: state.exclusions.sessions.slice(), pets: state.exclusions.pets.slice() },
      };
      if (opt.includeTrash === true) data.trash = structuredClone(state.trash);
      return data;
    });
  }

  async function importData(payload, options) {
    return serial(async () => {
      await ensureLoaded();
      if (!payload || typeof payload !== "object" || !Array.isArray(payload.entries)) throw new MemoryCoreError("import data must contain an entries array", "INVALID_IMPORT");
      if (payload.format !== undefined && payload.format !== "memory-book-export") throw new MemoryCoreError("unsupported import format", "INVALID_IMPORT");
      const opt = options || {};
      const mode = opt.mode === "replace" ? "replace" : "merge";
      const imported = sanitizeLoaded({
        entries: payload.entries,
        episodes: Array.isArray(payload.episodes) ? payload.episodes : [],
        exclusions: payload.exclusions,
        trash: [],
      });
      const timestamp = now();
      const snapshotPath = opt.snapshot === false ? null : await writeSnapshot("pre-import-" + mode);
      const counts = { entries: { added: 0, merged: 0, skipped: 0 }, episodes: { added: 0, skipped: 0 } };
      if (mode === "replace") {
        state.entries = imported.entries;
        state.episodes = imported.episodes;
        state.exclusions = imported.exclusions;
        counts.entries.added = state.entries.length;
        counts.episodes.added = state.episodes.length;
      } else {
        for (const incoming of imported.entries) {
          if (state.entries.some((entry) => entry.id === incoming.id)) { counts.entries.skipped += 1; continue; }
          const duplicate = state.entries.find((entry) => entry.scope === incoming.scope && (entry.status === "active" || entry.status === "candidate") && normalizeKey(entry.text) === normalizeKey(incoming.text));
          if (duplicate) {
            duplicate.tags = normalizeTags([...(duplicate.tags || []), ...(incoming.tags || [])]);
            duplicate.importance = Math.max(duplicate.importance || 1, incoming.importance || 1);
            duplicate.pinned = duplicate.pinned === true || incoming.pinned === true;
            duplicate.sources = mergeSources(duplicate.sources, incoming.sources || []);
            if (incoming.status === "active") { duplicate.status = "active"; duplicate.lastConfirmedAt = timestamp; }
            duplicate.updatedAt = timestamp;
            counts.entries.merged += 1;
          } else {
            state.entries.push(incoming);
            counts.entries.added += 1;
          }
        }
        for (const incoming of imported.episodes) {
          if (state.episodes.some((episode) => episode.id === incoming.id || (episode.petId === incoming.petId && episode.ts === incoming.ts))) { counts.episodes.skipped += 1; continue; }
          state.episodes.push(incoming);
          counts.episodes.added += 1;
        }
        state.episodes = state.episodes.slice(-MAX_EPISODES);
        state.exclusions.sessions = [...new Set([...state.exclusions.sessions, ...imported.exclusions.sessions])];
        state.exclusions.pets = state.exclusions.pets.includes("*") || imported.exclusions.pets.includes("*")
          ? ["*"]
          : [...new Set([...state.exclusions.pets, ...imported.exclusions.pets])];
      }
      state.updatedAt = timestamp;
      await persist();
      return { mode, ...counts, snapshotPath };
    });
  }

  async function getExclusions() {
    return serial(async () => {
      await ensureLoaded();
      return { sessions: state.exclusions.sessions.slice(), pets: state.exclusions.pets.slice() };
    });
  }

  async function setExclusion(kind, id, excluded) {
    return serial(async () => {
      await ensureLoaded();
      if (kind !== "session" && kind !== "pet") throw new MemoryCoreError("exclusion kind must be session or pet", "INVALID_KIND");
      const value = typeof id === "string" ? id.trim() : "";
      if (value === "") throw new MemoryCoreError("exclusion id must not be empty", "INVALID_ID");
      if (value.length > (kind === "session" ? 200 : 100)) throw new MemoryCoreError("exclusion id is too long", "INVALID_ID");
      const key = kind === "session" ? "sessions" : "pets";
      if (kind === "pet" && value === "*") {
        // The global pet switch is atomic: pausing all pets replaces individual pet pauses, and resuming all clears them.
        state.exclusions.pets = excluded ? ["*"] : [];
      } else {
        const current = new Set(state.exclusions[key]);
        if (excluded) current.add(value); else current.delete(value);
        state.exclusions[key] = [...current];
      }
      state.updatedAt = now();
      await persist();
      return { sessions: state.exclusions.sessions.slice(), pets: state.exclusions.pets.slice() };
    });
  }

  return Object.freeze({
    filePath,
    remember,
    update,
    forget,
    forgetEpisode,
    get,
    list,
    search,
    recall,
    recallDetailed,
    stats,
    recordEpisode,
    listEpisodes,
    searchEpisodes,
    listTrash,
    restore,
    purgeTrash,
    bulkReviewCandidates,
    createSnapshot,
    exportData,
    importData,
    getExclusions,
    setExclusion,
    trashRetentionDays,
  });
}
