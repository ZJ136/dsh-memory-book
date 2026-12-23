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
import { createHash, randomUUID } from "node:crypto";
import { cosineSimilarity, combineHybridScore, normalizeLexicalScore } from "./memory-hybrid.js";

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

const SENSITIVE_PATTERNS = [
  { kind: "private-key", regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, replace: "[REDACTED private key]" },
  { kind: "bearer-token", regex: /\bBearer\s+[A-Za-z0-9._~+\/-]{16,}=*/gi, replace: "Bearer [REDACTED]" },
  { kind: "authorization-header", regex: /\bAuthorization\s*:\s*(?:Basic|Bearer)\s+[A-Za-z0-9._~+\/-]{8,}=*/gi, replace: "Authorization: [REDACTED]" },
  { kind: "api-key", regex: /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/g, replace: "[REDACTED key]" },
  { kind: "jwt", regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, replace: "[REDACTED token]" },
  { kind: "credential-assignment", regex: /\b(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key)\s*[:=：]\s*([^\s,，;；]{4,})/gi, replace: (_match, label) => label + "=[REDACTED]" },
  { kind: "credential-sentence", regex: /\b(password|passwd|secret|token)\s+is\s+([^\s,.;]{4,})/gi, replace: (_match, label) => label + " is [REDACTED]" },
  { kind: "credential-zh", regex: /(密码|口令|令牌|密钥|验证码)\s*(?:是|为|[:：=])\s*[^\s,，。；;]{4,}/g, replace: (_match, label) => label + "：[REDACTED]" },
];

export function scanSensitive(value) {
  const text = normalizeMemoryText(String(value ?? ""));
  const kinds = [];
  for (const pattern of SENSITIVE_PATTERNS) {
    const probe = new RegExp(pattern.regex.source, pattern.regex.flags.includes("g") ? pattern.regex.flags : pattern.regex.flags + "g");
    probe.lastIndex = 0;
    if (probe.test(text)) kinds.push(pattern.kind);
  }
  return kinds;
}

export function redactSensitive(value) {
  let text = normalizeMemoryText(String(value ?? ""));
  const kinds = scanSensitive(text);
  if (kinds.length === 0) return { text, redacted: false, kinds: [] };
  for (const pattern of SENSITIVE_PATTERNS) {
    pattern.regex.lastIndex = 0;
    text = text.replace(pattern.regex, pattern.replace);
  }
  return { text: normalizeMemoryText(text), redacted: true, kinds };
}

function sanitizeText(value) {
  return redactSensitive(value).text;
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

const AFFECT_TARGET_TYPES = ["memory", "persona", "session"];
const AFFECT_HISTORY_ACTIONS = ["created", "updated", "forgotten", "cleared", "cascade", "imported"];

function normalizeAffectOwner(value) {
  if (typeof value !== "string") return "";
  const owner = value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(owner) ? owner : "";
}

function normalizeAffectSource(value) {
  if (typeof value !== "string") return undefined;
  const source = value.trim();
  return /^[a-z][a-z0-9_.:-]{0,39}$/.test(source) ? source : undefined;
}

function normalizeAffectTags(value) {
  const list = Array.isArray(value) ? value : (value === undefined || value === null ? [] : [value]);
  return normalizeTags(list.map((item) => (typeof item === "string" ? sanitizeText(item) : item))).slice(0, 8);
}

function normalizeAffectSalience(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback === undefined ? 3 : fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback === undefined ? 3 : fallback;
  return Math.max(1, Math.min(5, Math.round(number)));
}

function cleanSource(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = {};
  if (typeof value.sessionId === "string" && value.sessionId.trim() !== "") source.sessionId = value.sessionId.trim().slice(0, 200);
  if (Number.isInteger(value.eventSeq)) source.eventSeq = value.eventSeq;
  if (typeof value.petId === "string" && value.petId.trim() !== "") source.petId = value.petId.trim().slice(0, 100);
  if (Number.isFinite(value.turnTs)) source.turnTs = Math.trunc(value.turnTs);
  if (typeof value.quote === "string" && value.quote.trim() !== "") source.quote = clipString(sanitizeText(value.quote), 500);
  if (typeof value.note === "string" && value.note.trim() !== "") source.note = sanitizeText(value.note).slice(0, 300);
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

function cleanEvidence(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = typeof value.source === "string" ? value.source.trim().toLowerCase() : "";
  if (!/^[a-z][a-z0-9_-]{0,39}$/.test(source)) return null;
  const evidence = { source };
  const addText = (key, max) => {
    if (typeof value[key] === "string" && value[key].trim() !== "") evidence[key] = clipString(sanitizeText(value[key]), max);
  };
  addText("refId", 200);
  addText("title", 200);
  addText("quote", 500);
  addText("sessionId", 200);
  addText("path", 320);
  addText("treeId", 100);
  addText("taskId", 100);
  addText("petId", 100);
  addText("note", 300);
  if (Number.isInteger(value.eventSeq) && value.eventSeq >= 0) evidence.eventSeq = value.eventSeq;
  if (Number.isInteger(value.line) && value.line >= 1) evidence.line = value.line;
  if (Number.isFinite(value.time)) evidence.time = Math.trunc(value.time);
  return Object.keys(evidence).length > 1 ? evidence : null;
}

function evidenceKey(evidence) {
  return JSON.stringify([
    evidence.source || "", evidence.refId || "", evidence.title || "", evidence.quote || "",
    evidence.sessionId || "", evidence.eventSeq ?? "", evidence.path || "", evidence.line ?? "",
    evidence.treeId || "", evidence.taskId || "", evidence.petId || "", evidence.time ?? "", evidence.note || "",
  ]);
}

function mergeEvidence(existing, additions) {
  const result = [];
  const seen = new Set();
  for (const candidate of [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(additions) ? additions : [])]) {
    const evidence = cleanEvidence(candidate);
    if (!evidence) continue;
    const key = evidenceKey(evidence);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(evidence);
    if (result.length >= 16) break;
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

const searchTextCache = new WeakMap();

function entrySearchText(entry) {
  const cached = searchTextCache.get(entry);
  if (cached && cached.text === entry.text && cached.tags === entry.tags && cached.kind === entry.kind && cached.scope === entry.scope) return cached.value;
  const value = (entry.text + " " + (entry.tags || []).join(" ") + " " + entry.kind + " " + entry.scope).toLowerCase();
  searchTextCache.set(entry, { text: entry.text, tags: entry.tags, kind: entry.kind, scope: entry.scope, value });
  return value;
}

function feedbackBoost(entry) {
  const feedback = entry && entry.feedback;
  if (!feedback || typeof feedback !== "object") return 0;
  const helpful = Math.max(0, Math.min(20, Number(feedback.helpful) || 0));
  const notHelpful = Math.max(0, Math.min(20, Number(feedback.notHelpful) || 0));
  return Math.min(4, helpful * 0.75) - Math.min(4, notHelpful * 0.5);
}

function scoreText(haystack, query, tokens, recency, importance, pinned, normalizedQuery) {
  const needle = normalizedQuery !== undefined ? normalizedQuery : normalizeKey(query);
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

const episodeTextCache = new WeakMap();

function episodeText(episode) {
  const cached = episodeTextCache.get(episode);
  if (cached && cached.userText === episode.userText && cached.replyText === episode.replyText) return cached.value;
  const value = ("用户：" + episode.userText + "\n宠物：" + episode.replyText).toLowerCase();
  episodeTextCache.set(episode, { userText: episode.userText, replyText: episode.replyText, value });
  return value;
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

function stripNegations(text) {
  return normalizeKey(text).replace(/不|没|没有|不是|无|not|no|never/g, "").replace(/\s+/g, " ").trim();
}

function compareMemoryTexts(a, b) {
  const left = normalizeKey(a.text);
  const right = normalizeKey(b.text);
  if (left === right) return null;
  const leftNoNegation = stripNegations(a.text);
  const rightNoNegation = stripNegations(b.text);
  const hasNegation = (text) => /不|没|不是|无|\bnot\b|\bno\b|\bnever\b/.test(text);
  if (leftNoNegation !== "" && (leftNoNegation === right || rightNoNegation === left || (leftNoNegation === rightNoNegation && (hasNegation(left) || hasNegation(right))))) {
    return { kind: "opposite", similarity: 1 };
  }
  if (/\d/.test(left) && /\d/.test(right) && left.replace(/\d+/g, "#") === right.replace(/\d+/g, "#")) {
    return { kind: "different_value", similarity: 1 };
  }
  const leftTokens = new Set(tokensOf(a.text));
  const rightTokens = new Set(tokensOf(b.text));
  let intersection = 0;
  for (const token of leftTokens) if (rightTokens.has(token)) intersection += 1;
  const union = leftTokens.size + rightTokens.size - intersection;
  const similarity = union > 0 ? intersection / union : 0;
  if (similarity >= 0.72) return { kind: "near_duplicate", similarity };
  if (similarity >= 0.45) return { kind: "overlap", similarity };
  return null;
}

function conflictProposalId(ids, kind) {
  return "con_" + createHash("sha1").update(ids.slice().sort().join("|") + "|" + kind).digest("hex").slice(0, 16);
}

export function createMemoryCore(options) {
  const opts = options || {};
  if (!opts.filePath) throw new Error("createMemoryCore requires filePath");
  const filePath = opts.filePath;
  const now = typeof opts.now === "function" ? opts.now : Date.now;
  const log = opts.log || null;
  const trashRetentionDays = Number.isFinite(opts.trashRetentionDays) ? Math.max(1, Math.min(3650, Math.floor(opts.trashRetentionDays))) : 30;
  const trashRetentionMs = trashRetentionDays * 24 * 60 * 60 * 1000;
  const staleAfterDays = Number.isFinite(opts.staleAfterDays) ? Math.max(0, Math.min(3650, Math.floor(opts.staleAfterDays))) : 180;
  const maxAffectPerOwner = Number.isFinite(opts.maxAffectPerOwner) ? Math.max(1, Math.min(1000, Math.floor(opts.maxAffectPerOwner))) : 200;
  const maxAffectHistory = Number.isFinite(opts.maxAffectHistory) ? Math.max(0, Math.min(5000, Math.floor(opts.maxAffectHistory))) : 500;
  const maxAffectWritesPerMinute = Number.isFinite(opts.maxAffectWritesPerMinute) ? Math.max(0, Math.min(10000, Math.floor(opts.maxAffectWritesPerMinute))) : 60;
  const affectFilePath = typeof opts.affectFilePath === "string" && opts.affectFilePath.trim() !== "" ? opts.affectFilePath.trim() : path.join(path.dirname(filePath), path.basename(filePath, path.extname(filePath)) + "-affect.json");
  const affectWriteWindow = new Map();
  const defaultEmbed = typeof opts.embed === "function" ? opts.embed : null;
  const lockPath = filePath + ".lock";
  const lockTimeoutMs = Number.isFinite(opts.lockTimeoutMs) ? Math.max(0, Math.min(120000, Math.floor(opts.lockTimeoutMs))) : 15000;
  const lockStaleMs = Number.isFinite(opts.lockStaleMs) ? Math.max(1000, Math.min(600000, Math.floor(opts.lockStaleMs))) : 30000;

  let state = null;
  let chain = Promise.resolve();
  let lastPersistedMemory = null;
  let lastPersistedAffect = null;
  let loadedSignature = null;
  let pendingMigration = false;
  let pendingMigrationSnapshot = null;

  async function fileSignature(target) {
    try {
      const stat = await fs.stat(target, { bigint: true });
      return stat.size.toString() + ":" + stat.mtimeNs.toString();
    } catch (error) {
      if (error && error.code === "ENOENT") return "missing";
      throw error;
    }
  }

  async function diskSignature() {
    return (await fileSignature(filePath)) + "|" + (await fileSignature(affectFilePath));
  }

  async function acquireStoreLock() {
    const token = process.pid + "-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    const deadline = Date.now() + lockTimeoutMs;
    await fs.mkdir(path.dirname(lockPath), { recursive: true });
    for (;;) {
      let handle = null;
      try {
        handle = await fs.open(lockPath, "wx");
      } catch (error) {
        if (!error || error.code !== "EEXIST") throw error;
      }
      if (handle) {
        try {
          await handle.writeFile(JSON.stringify({ token, pid: process.pid, at: Date.now() }), "utf8");
          await handle.close();
        } catch (error) {
          try { await handle.close(); } catch { /* best effort */ }
          try { await fs.unlink(lockPath); } catch { /* best effort */ }
          throw error;
        }
        const heartbeat = setInterval(() => {
          fs.utimes(lockPath, new Date(), new Date()).catch(() => {});
        }, Math.max(1000, Math.floor(lockStaleMs / 3)));
        if (typeof heartbeat.unref === "function") heartbeat.unref();
        return { token, heartbeat };
      }
      try {
        const stat = await fs.stat(lockPath);
        if (Date.now() - stat.mtimeMs > lockStaleMs) {
          const recheck = await fs.stat(lockPath).catch(() => null);
          if (recheck && Date.now() - recheck.mtimeMs > lockStaleMs) {
            try { await fs.unlink(lockPath); } catch { /* another waiter may have removed it */ }
            continue;
          }
        }
      } catch (error) {
        if (error && error.code === "ENOENT") continue;
        throw error;
      }
      if (Date.now() >= deadline) throw new MemoryCoreError("memory store is busy (lock timeout)", "STORE_BUSY");
      await new Promise((resolve) => setTimeout(resolve, 10 + Math.floor(Math.random() * 15)));
    }
  }

  async function releaseStoreLock(lock) {
    clearInterval(lock.heartbeat);
    try {
      const raw = await fs.readFile(lockPath, "utf8");
      const info = JSON.parse(raw);
      if (!info || info.token !== lock.token) return;
    } catch { return; }
    try { await fs.unlink(lockPath); } catch { /* best effort */ }
  }

  async function refreshIfChanged() {
    if (state === null) return;
    const signature = await diskSignature();
    if (signature !== loadedSignature) state = null;
  }

  async function runSerialized(fn, write) {
    if (!write) {
      await refreshIfChanged();
      return fn();
    }
    const lock = await acquireStoreLock();
    try {
      await refreshIfChanged();
      return await fn();
    } finally {
      await releaseStoreLock(lock);
    }
  }

  function serial(fn) {
    const run = chain.then(() => runSerialized(fn, false), () => runSerialized(fn, false));
    chain = run.then(() => undefined, () => undefined);
    return run;
  }

  function serialWrite(fn) {
    const run = chain.then(() => runSerialized(fn, true), () => runSerialized(fn, true));
    chain = run.then(() => undefined, () => undefined);
    return run;
  }

  function emptyState() {
    const timestamp = now();
    return { version: 1, createdAt: timestamp, updatedAt: timestamp, entries: [], episodes: [], exclusions: { sessions: [], pets: [] }, trash: [], sourceFeedback: {}, affect: [], affectHistory: [] };
  }

  function sanitizeAffectRecord(record) {
    if (!record || typeof record !== "object" || typeof record.id !== "string" || record.id.trim() === "") return null;
    const owner = normalizeAffectOwner(record.owner);
    if (owner === "") return null;
    const sessionId = typeof record.sessionId === "string" && record.sessionId.trim() !== "" ? record.sessionId.trim().slice(0, 200) : undefined;
    let targetType = AFFECT_TARGET_TYPES.includes(record.targetType) ? record.targetType : (typeof record.targetId === "string" && record.targetId.trim() !== "" ? "memory" : "persona");
    let targetId = typeof record.targetId === "string" && record.targetId.trim() !== "" ? record.targetId.trim().slice(0, 200) : undefined;
    if (targetType === "session" && !targetId && sessionId) targetId = sessionId;
    if (targetType === "memory" && !targetId) return null;
    const createdAt = Number.isFinite(record.createdAt) ? record.createdAt : now();
    const updatedAt = Number.isFinite(record.updatedAt) ? record.updatedAt : createdAt;
    const note = typeof record.note === "string" && record.note.trim() !== "" ? clipString(sanitizeText(record.note), 500) : undefined;
    const createdBy = normalizeAffectSource(record.createdBy);
    const updatedBy = normalizeAffectSource(record.updatedBy);
    const revision = Number.isInteger(record.revision) && record.revision > 0 ? Math.min(record.revision, 1000000) : undefined;
    return {
      id: record.id.trim().slice(0, 100),
      owner,
      ...(sessionId ? { sessionId } : {}),
      targetType,
      ...(targetId ? { targetId } : {}),
      salience: normalizeAffectSalience(record.salience, 3),
      tags: normalizeAffectTags(record.tags),
      ...(note ? { note } : {}),
      createdAt,
      updatedAt,
      ...(Number.isFinite(record.expiresAt) ? { expiresAt: Math.trunc(record.expiresAt) } : {}),
      ...(createdBy ? { createdBy } : {}),
      ...(updatedBy ? { updatedBy } : {}),
      ...(revision !== undefined ? { revision } : {}),
    };
  }

  function sanitizeTrashItem(item) {
    const clone = structuredClone(item);
    if (typeof clone.text === "string") clone.text = sanitizeText(clone.text);
    if (typeof clone.userText === "string") clone.userText = sanitizeText(clone.userText);
    if (typeof clone.replyText === "string") clone.replyText = sanitizeText(clone.replyText);
    if (Array.isArray(clone.sources)) clone.sources = clone.sources.map(cleanSource).filter(Boolean).slice(0, 12);
    if (Array.isArray(clone.evidence)) clone.evidence = mergeEvidence([], clone.evidence);
    return clone;
  }

  function sanitizeAffectHistoryEvent(event) {
    if (!event || typeof event !== "object" || typeof event.id !== "string" || event.id.trim() === "") return null;
    if (!AFFECT_HISTORY_ACTIONS.includes(event.action)) return null;
    const source = normalizeAffectSource(event.source) || "unknown";
    const out = {
      id: event.id.trim().slice(0, 100),
      at: Number.isFinite(event.at) ? event.at : now(),
      action: event.action,
      source,
    };
    if (typeof event.affectId === "string" && event.affectId.trim() !== "") out.affectId = event.affectId.trim().slice(0, 100);
    const owner = normalizeAffectOwner(event.owner);
    if (owner !== "") out.owner = owner;
    if (AFFECT_TARGET_TYPES.includes(event.targetType)) out.targetType = event.targetType;
    if (typeof event.targetId === "string" && event.targetId.trim() !== "") out.targetId = event.targetId.trim().slice(0, 200);
    if (Number.isInteger(event.revision) && event.revision > 0) out.revision = Math.min(event.revision, 1000000);
    if (Number.isFinite(event.removed)) out.removed = Math.max(0, Math.floor(event.removed));
    if (Number.isFinite(event.count)) out.count = Math.max(0, Math.floor(event.count));
    if (typeof event.mode === "string" && ["replace", "merge"].includes(event.mode)) out.mode = event.mode;
    return out;
  }

  function sanitizeLoaded(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("memory store root is not an object");
    const next = emptyState();
    if (typeof parsed.createdAt === "number") next.createdAt = parsed.createdAt;
    if (typeof parsed.updatedAt === "number") next.updatedAt = parsed.updatedAt;
    const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
    next.entries = entries.filter((entry) => entry && typeof entry === "object" && typeof entry.id === "string" && typeof entry.text === "string").map((entry) => ({
      id: entry.id,
      text: sanitizeText(entry.text),
      kind: MEMORY_KINDS.includes(entry.kind) ? entry.kind : "fact",
      scope: typeof entry.scope === "string" ? entry.scope : "user",
      tags: normalizeTags(entry.tags),
      importance: normalizeImportance(entry.importance, 3),
      pinned: entry.pinned === true,
      status: MEMORY_STATUSES.includes(entry.status) ? entry.status : "active",
      sources: Array.isArray(entry.sources) ? entry.sources.map(cleanSource).filter(Boolean).slice(0, 12) : [],
      evidence: mergeEvidence([], Array.isArray(entry.evidence) ? entry.evidence : []),
      ...(Array.isArray(entry.consolidates) ? { consolidates: [...new Set(entry.consolidates.filter((id) => typeof id === "string" && id !== ""))].slice(0, 8) } : {}),
      ...(Number.isFinite(entry.archivedAt) ? { archivedAt: entry.archivedAt } : {}),
      ...(Number.isFinite(entry.consolidatedAt) ? { consolidatedAt: entry.consolidatedAt } : {}),
      ...(entry.feedback && typeof entry.feedback === "object" ? { feedback: { helpful: Math.max(0, Math.min(1000, Math.floor(Number(entry.feedback.helpful) || 0))), notHelpful: Math.max(0, Math.min(1000, Math.floor(Number(entry.feedback.notHelpful) || 0))), lastAt: Number.isFinite(entry.feedback.lastAt) ? entry.feedback.lastAt : null } } : {}),
      createdAt: Number.isFinite(entry.createdAt) ? entry.createdAt : now(),
      updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : now(),
      lastConfirmedAt: Number.isFinite(entry.lastConfirmedAt) ? entry.lastConfirmedAt : null,
    }));
    const episodes = Array.isArray(parsed.episodes) ? parsed.episodes : [];
    next.episodes = episodes.filter((episode) => episode && typeof episode === "object" && typeof episode.id === "string" && typeof episode.petId === "string").map((episode) => ({
      id: episode.id,
      petId: episode.petId,
      scope: typeof episode.scope === "string" ? episode.scope : "pet:" + episode.petId,
      userText: typeof episode.userText === "string" ? sanitizeText(episode.userText) : "",
      replyText: typeof episode.replyText === "string" ? sanitizeText(episode.replyText) : "",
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
    const rawSourceFeedback = parsed.sourceFeedback && typeof parsed.sourceFeedback === "object" && !Array.isArray(parsed.sourceFeedback) ? parsed.sourceFeedback : {};
    next.sourceFeedback = {};
    for (const [source, record] of Object.entries(rawSourceFeedback).slice(0, 64)) {
      if (!/^[a-z][a-z0-9_-]{0,39}$/.test(source) || !record || typeof record !== "object") continue;
      next.sourceFeedback[source] = {
        helpful: Math.max(0, Math.min(1000, Math.floor(Number(record.helpful) || 0))),
        notHelpful: Math.max(0, Math.min(1000, Math.floor(Number(record.notHelpful) || 0))),
        lastAt: Number.isFinite(record.lastAt) ? record.lastAt : null,
      };
    }
    const affect = Array.isArray(parsed.affect) ? parsed.affect : [];
    next.affect = affect.map(sanitizeAffectRecord).filter(Boolean).filter((record) => record.targetType !== "memory" || next.entries.some((entry) => entry.id === record.targetId)).slice(-1000);
    const historyEvents = (Array.isArray(parsed.affectHistory) ? parsed.affectHistory : []).map(sanitizeAffectHistoryEvent).filter(Boolean);
    next.affectHistory = maxAffectHistory === 0 ? [] : historyEvents.slice(-maxAffectHistory);
    const trash = Array.isArray(parsed.trash) ? parsed.trash : [];
    next.trash = trash
      .filter((item) => item && typeof item === "object" && (item.kind === "entry" || item.kind === "episode") && item.item && typeof item.item === "object" && typeof item.item.id === "string")
      .map((item) => ({
        kind: item.kind,
        item: sanitizeTrashItem(item.item),
        deletedAt: Number.isFinite(item.deletedAt) ? item.deletedAt : now(),
        expiresAt: Number.isFinite(item.expiresAt) ? item.expiresAt : now() + trashRetentionMs,
      }))
      .slice(-500);
    return next;
  }

  async function writeJsonAtomic(target, data) {
    await fs.mkdir(path.dirname(target), { recursive: true });
    const temp = target + "." + process.pid + "." + Date.now() + ".tmp";
    await fs.writeFile(temp, data, "utf8");
    try {
      await fs.rename(temp, target);
    } catch (renameError) {
      // Windows can reject replacing an existing file in a few antivirus/ACL
      // configurations; a direct write is still safer than losing the update.
      await fs.writeFile(target, data, "utf8");
      try { await fs.rm(temp, { force: true }); } catch { /* best effort */ }
    }
  }

  async function ensureLoaded() {
    if (state !== null) return;
    let memoryParsed = null;
    try {
      const raw = await fs.readFile(filePath, "utf8");
      try { memoryParsed = JSON.parse(raw); }
      catch (parseError) {
        const backup = filePath + ".corrupt-" + Date.now();
        try { await fs.rename(filePath, backup); } catch { /* keep going with empty state */ }
        if (log && typeof log.warn === "function") log.warn("[memory-book] memory store could not be parsed; moved to " + backup);
      }
    } catch (error) {
      if (!error || error.code !== "ENOENT") throw error;
    }

    let affectParsed = null;
    let affectExists = false;
    try {
      const rawAffect = await fs.readFile(affectFilePath, "utf8");
      affectExists = true;
      try { affectParsed = JSON.parse(rawAffect); }
      catch (parseError) {
        const backup = affectFilePath + ".corrupt-" + Date.now();
        try { await fs.rename(affectFilePath, backup); } catch { /* keep going with empty affect */ }
        if (log && typeof log.warn === "function") log.warn("[memory-book] affect store could not be parsed; moved to " + backup);
      }
    } catch (error) {
      if (!error || error.code !== "ENOENT") throw error;
    }

    const combined = memoryParsed && typeof memoryParsed === "object" && !Array.isArray(memoryParsed) ? { ...memoryParsed } : {};
    if (affectExists) {
      combined.affect = affectParsed && typeof affectParsed === "object" ? affectParsed.affect : [];
      combined.affectHistory = affectParsed && typeof affectParsed === "object" ? affectParsed.affectHistory : [];
    }
    state = sanitizeLoaded(combined);

    const hadLegacyAffect = memoryParsed && typeof memoryParsed === "object" && (
      (Array.isArray(memoryParsed.affect) && memoryParsed.affect.length > 0)
      || (Array.isArray(memoryParsed.affectHistory) && memoryParsed.affectHistory.length > 0)
    );
    // Reads never rewrite the store. The first locked write performs the split-file migration after a snapshot.
    pendingMigration = !affectExists && hadLegacyAffect;
    pendingMigrationSnapshot = pendingMigration ? structuredClone(state) : null;
    loadedSignature = await diskSignature();
  }

  async function persist() {
    const memoryState = { ...state };
    delete memoryState.affect;
    delete memoryState.affectHistory;
    const affectState = {
      version: 1,
      updatedAt: state.updatedAt,
      affect: state.affect || [],
      affectHistory: state.affectHistory || [],
    };
    const affectData = JSON.stringify(affectState, null, 2);
    const memoryData = JSON.stringify(memoryState, null, 2);
    const migrating = pendingMigration;
    if (migrating) {
      const migrationSnapshotState = pendingMigrationSnapshot || state;
      pendingMigration = false;
      pendingMigrationSnapshot = null;
      await snapshotBefore("pre-migration", migrationSnapshotState);
    }
    if (migrating || memoryData !== lastPersistedMemory) {
      await writeJsonAtomic(filePath, memoryData);
      lastPersistedMemory = memoryData;
    }
    if (migrating || affectData !== lastPersistedAffect) {
      await writeJsonAtomic(affectFilePath, affectData);
      lastPersistedAffect = affectData;
    }
    loadedSignature = await diskSignature();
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

  function pushAffectHistory(event) {
    if (maxAffectHistory === 0) return;
    if (!Array.isArray(state.affectHistory)) state.affectHistory = [];
    state.affectHistory.push({ id: "afl_" + randomUUID(), at: now(), ...event });
    if (state.affectHistory.length > maxAffectHistory) state.affectHistory = state.affectHistory.slice(-maxAffectHistory);
  }

  function removeAffectForMemories(ids) {
    const set = new Set((Array.isArray(ids) ? ids : []).filter((id) => typeof id === "string" && id !== ""));
    if (set.size === 0 || !Array.isArray(state.affect) || state.affect.length === 0) return 0;
    const before = state.affect.length;
    state.affect = state.affect.filter((record) => !(record.targetType === "memory" && set.has(record.targetId)));
    const removed = before - state.affect.length;
    if (removed > 0) pushAffectHistory({ action: "cascade", source: "cascade", removed });
    return removed;
  }

  function retireConsolidated(entry, timestamp) {
    if (!Array.isArray(entry.consolidates) || entry.consolidates.length === 0) return 0;
    const ids = new Set(entry.consolidates.filter((id) => typeof id === "string" && id !== entry.id));
    if (ids.size === 0) return 0;
    let retired = 0;
    const remaining = [];
    for (const original of state.entries) {
      if (ids.has(original.id) && (original.status === "active" || original.status === "candidate")) {
        state.trash.push({ kind: "entry", item: structuredClone(original), deletedAt: timestamp, expiresAt: timestamp + trashRetentionMs });
        retired += 1;
      } else {
        remaining.push(original);
      }
    }
    if (retired > 0) {
      state.entries = remaining;
      state.trash = state.trash.slice(-500);
      removeAffectForMemories([...ids]);
    }
    return retired;
  }

  async function remember(input) {
    return serialWrite(async () => {
      await ensureLoaded();
      if (!input || typeof input !== "object") throw new MemoryCoreError("memory input must be an object", "INVALID_INPUT");
      const safeText = redactSensitive(input.text);
      const text = safeText.text;
      if (text === "") throw new MemoryCoreError("memory text must not be empty", "INVALID_TEXT");
      if (text.length > 2000) throw new MemoryCoreError("memory text must be 2000 characters or fewer", "INVALID_TEXT");
      const scope = normalizeScope(input.scope, "user");
      const kind = normalizeKind(input.kind, "fact");
      const tags = normalizeTags(input.tags);
      const importance = normalizeImportance(input.importance, 3);
      const pinned = input.pinned === true;
      const status = input.status === "candidate" ? "candidate" : "active";
      const source = cleanSource(input.source);
      const evidence = mergeEvidence([], Array.isArray(input.evidence) ? input.evidence : []);
      const consolidates = Array.isArray(input.consolidates) ? [...new Set(input.consolidates.filter((id) => typeof id === "string" && id !== ""))].slice(0, 8) : [];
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
        existing.evidence = mergeEvidence(existing.evidence, evidence);
        if (consolidates.length > 0) existing.consolidates = [...new Set([...(existing.consolidates || []), ...consolidates])].slice(0, 8);
        state.updatedAt = timestamp;
        await persist();
        return { entry: toPublicEntry(existing), created: false, ...(safeText.redacted ? { redacted: true } : {}) };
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
        evidence,
        ...(consolidates.length > 0 ? { consolidates } : {}),
        createdAt: timestamp,
        updatedAt: timestamp,
        lastConfirmedAt: status === "active" ? timestamp : null,
      };
      state.entries.push(entry);
      state.updatedAt = timestamp;
      await persist();
      return { entry: toPublicEntry(entry), created: true, ...(safeText.redacted ? { redacted: true } : {}) };
    });
  }

  async function update(id, patch) {
    return serialWrite(async () => {
      await ensureLoaded();
      if (typeof id !== "string" || id === "") throw new MemoryCoreError("memory id is required", "INVALID_ID");
      const entry = findEntry(id);
      if (!entry) throw new MemoryCoreError("memory not found: " + id, "NOT_FOUND");
      if (!patch || typeof patch !== "object") throw new MemoryCoreError("patch must be an object", "INVALID_INPUT");
      if (patch.text !== undefined) {
        const text = redactSensitive(patch.text).text;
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
        if (entry.status === "active" && previous !== "active") {
          const confirmedAt = now();
          entry.lastConfirmedAt = confirmedAt;
          if (Array.isArray(entry.consolidates) && entry.consolidates.length > 0) {
            retireConsolidated(entry, confirmedAt);
            entry.consolidatedAt = confirmedAt;
          }
        }
      }
      if (patch.source !== undefined) entry.sources = mergeSources(entry.sources, [cleanSource(patch.source)].filter(Boolean));
      if (patch.evidence !== undefined) entry.evidence = mergeEvidence(entry.evidence, Array.isArray(patch.evidence) ? patch.evidence : [patch.evidence]);
      entry.updatedAt = now();
      state.updatedAt = entry.updatedAt;
      await persist();
      return toPublicEntry(entry);
    });
  }

  async function recordFeedback(id, value) {
    return serialWrite(async () => {
      await ensureLoaded();
      if (typeof id !== "string" || id === "") throw new MemoryCoreError("memory id is required", "INVALID_ID");
      const entry = findEntry(id);
      if (!entry) throw new MemoryCoreError("memory not found: " + id, "NOT_FOUND");
      if (value !== "helpful" && value !== "not_helpful") throw new MemoryCoreError("feedback must be helpful or not_helpful", "INVALID_INPUT");
      const timestamp = now();
      const previous = entry.feedback && typeof entry.feedback === "object" ? entry.feedback : { helpful: 0, notHelpful: 0, lastAt: null };
      entry.feedback = {
        helpful: Math.max(0, Math.min(1000, Math.floor(Number(previous.helpful) || 0))),
        notHelpful: Math.max(0, Math.min(1000, Math.floor(Number(previous.notHelpful) || 0))),
        lastAt: timestamp,
      };
      if (value === "helpful") entry.feedback.helpful = Math.min(1000, entry.feedback.helpful + 1);
      else entry.feedback.notHelpful = Math.min(1000, entry.feedback.notHelpful + 1);
      state.updatedAt = timestamp;
      await persist();
      return toPublicEntry(entry);
    });
  }

  async function recordSourceFeedback(source, value) {
    return serialWrite(async () => {
      await ensureLoaded();
      const id = typeof source === "string" ? source.trim().toLowerCase() : "";
      if (!/^[a-z][a-z0-9_-]{0,39}$/.test(id)) throw new MemoryCoreError("source feedback id must match [a-z][a-z0-9_-]{0,39}", "INVALID_SOURCE");
      if (value !== "helpful" && value !== "not_helpful") throw new MemoryCoreError("feedback must be helpful or not_helpful", "INVALID_INPUT");
      const timestamp = now();
      const previous = state.sourceFeedback && state.sourceFeedback[id] ? state.sourceFeedback[id] : { helpful: 0, notHelpful: 0, lastAt: null };
      const next = {
        helpful: Math.max(0, Math.min(1000, Math.floor(Number(previous.helpful) || 0))),
        notHelpful: Math.max(0, Math.min(1000, Math.floor(Number(previous.notHelpful) || 0))),
        lastAt: timestamp,
      };
      if (value === "helpful") next.helpful = Math.min(1000, next.helpful + 1);
      else next.notHelpful = Math.min(1000, next.notHelpful + 1);
      if (!state.sourceFeedback || typeof state.sourceFeedback !== "object" || Array.isArray(state.sourceFeedback)) state.sourceFeedback = {};
      state.sourceFeedback[id] = next;
      state.updatedAt = timestamp;
      await persist();
      return { source: id, ...next };
    });
  }

  async function getSourceFeedback() {
    return serial(async () => {
      await ensureLoaded();
      return structuredClone(state.sourceFeedback || {});
    });
  }

  async function forget(id) {
    return serialWrite(async () => {
      await ensureLoaded();
      const index = state.entries.findIndex((entry) => entry.id === id);
      if (index < 0) return null;
      const [removed] = state.entries.splice(index, 1);
      removeAffectForMemories([id]);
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

  async function getProvenance(id) {
    return serial(async () => {
      await ensureLoaded();
      if (typeof id !== "string" || id === "") throw new MemoryCoreError("memory id is required", "INVALID_ID");
      const entry = findEntry(id);
      if (!entry) throw new MemoryCoreError("memory not found: " + id, "NOT_FOUND");
      const resolveReference = (referenceId) => {
        const current = findEntry(referenceId);
        if (current) return { id: referenceId, text: clipString(current.text, 300), status: current.status };
        const trashed = state.trash.find((record) => record && record.kind === "entry" && record.item && record.item.id === referenceId);
        if (trashed) return { id: referenceId, text: clipString(trashed.item.text, 300), status: "trash", deletedAt: trashed.deletedAt };
        return { id: referenceId, missing: true };
      };
      const evidence = (Array.isArray(entry.evidence) ? entry.evidence : []).map((item) => (
        item && item.source === "memory" && typeof item.refId === "string"
          ? { ...structuredClone(item), resolved: resolveReference(item.refId) }
          : structuredClone(item)
      ));
      const consolidates = (Array.isArray(entry.consolidates) ? entry.consolidates : []).map(resolveReference);
      return {
        ok: true,
        entry: toPublicEntry(entry),
        evidence,
        sources: structuredClone(entry.sources || []),
        consolidates,
        generatedAt: now(),
      };
    });
  }

  async function markAffect(input) {
    return serialWrite(async () => {
      await ensureLoaded();
      if (!input || typeof input !== "object") throw new MemoryCoreError("affect input must be an object", "INVALID_INPUT");
      const owner = normalizeAffectOwner(input.owner);
      if (owner === "") throw new MemoryCoreError("affect owner must match [A-Za-z0-9][A-Za-z0-9_.:-]{0,79}", "INVALID_OWNER");
      if (owner.startsWith("pet:") && owner.length > 4 && isPetExcluded(owner.slice(4))) throw new MemoryCoreError("this pet is paused in Memory Book", "EXCLUDED");
      const sessionId = typeof input.sessionId === "string" && input.sessionId.trim() !== "" ? input.sessionId.trim().slice(0, 200) : undefined;
      const targetType = input.targetType === undefined ? (input.targetId !== undefined ? "memory" : "persona") : input.targetType;
      if (!AFFECT_TARGET_TYPES.includes(targetType)) throw new MemoryCoreError("affect targetType must be memory, persona, or session", "INVALID_TARGET_TYPE");
      let targetId = typeof input.targetId === "string" && input.targetId.trim() !== "" ? input.targetId.trim().slice(0, 200) : undefined;
      if (targetType === "session" && !targetId && sessionId) targetId = sessionId;
      if (targetType === "memory") {
        if (!targetId) throw new MemoryCoreError("memory affect requires targetId", "INVALID_TARGET");
        const target = findEntry(targetId);
        if (!target || isEntryExcluded(target)) throw new MemoryCoreError("memory not found: " + targetId, "NOT_FOUND");
      }
      if (targetType === "session" && !targetId) throw new MemoryCoreError("session affect requires targetId or sessionId", "INVALID_TARGET");
      if (sessionId && state.exclusions.sessions.includes(sessionId)) throw new MemoryCoreError("this session is excluded from memory", "EXCLUDED");
      if (targetType === "session" && targetId && state.exclusions.sessions.includes(targetId)) throw new MemoryCoreError("this session is excluded from memory", "EXCLUDED");
      const timestamp = now();
      const inputSource = normalizeAffectSource(input.source);
      const existing = state.affect.find((record) => record.owner === owner && (record.sessionId || "") === (sessionId || "") && record.targetType === targetType && (record.targetId || "") === (targetId || ""));
      const source = inputSource || (existing && normalizeAffectSource(existing.updatedBy)) || (existing && normalizeAffectSource(existing.createdBy)) || "unknown";
      if (maxAffectWritesPerMinute > 0) {
        const recent = (affectWriteWindow.get(owner) || []).filter((at) => at > timestamp - 60000);
        if (recent.length >= maxAffectWritesPerMinute) throw new MemoryCoreError("affect write rate limit reached for owner (max " + maxAffectWritesPerMinute + " per minute)", "AFFECT_RATE_LIMIT");
        affectWriteWindow.set(owner, recent);
      }
      if (!existing) {
        const activeForOwner = state.affect.filter((record) => record.owner === owner && !(Number.isFinite(record.expiresAt) && record.expiresAt <= timestamp)).length;
        if (activeForOwner >= maxAffectPerOwner) throw new MemoryCoreError("affect limit reached for owner (max " + maxAffectPerOwner + ")", "AFFECT_LIMIT");
      }
      const salience = input.salience !== undefined ? normalizeAffectSalience(input.salience, existing ? existing.salience : 3) : (existing ? existing.salience : 3);
      const tags = input.tags !== undefined ? normalizeAffectTags(input.tags) : (existing ? existing.tags : []);
      let note = existing && existing.note ? existing.note : undefined;
      if (input.note !== undefined) {
        const normalized = typeof input.note === "string" ? clipString(sanitizeText(input.note), 500) : "";
        note = normalized === "" ? undefined : normalized;
      }
      let expiresAt = existing && Number.isFinite(existing.expiresAt) ? existing.expiresAt : undefined;
      if (input.expiresAt !== undefined) {
        if (input.expiresAt === null || input.expiresAt === "") expiresAt = undefined;
        else if (Number.isFinite(Number(input.expiresAt))) expiresAt = Math.trunc(Number(input.expiresAt));
        else throw new MemoryCoreError("affect expiresAt must be a timestamp or null", "INVALID_EXPIRES");
      }
      const record = existing || {
        id: "aff_" + randomUUID(),
        owner,
        ...(sessionId ? { sessionId } : {}),
        targetType,
        ...(targetId ? { targetId } : {}),
        salience,
        tags,
        createdAt: timestamp,
        createdBy: source,
        revision: 1,
      };
      if (!record.createdBy) record.createdBy = source;
      if (existing) record.revision = (Number.isInteger(record.revision) && record.revision > 0 ? record.revision : 1) + 1;
      record.updatedBy = source;
      record.salience = salience;
      record.tags = tags;
      if (note === undefined) delete record.note; else record.note = note;
      if (expiresAt === undefined) delete record.expiresAt; else record.expiresAt = expiresAt;
      record.updatedAt = timestamp;
      if (!existing) state.affect.push(record);
      if (state.affect.length > 1000) {
        state.affect.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
        state.affect = state.affect.slice(-1000);
      }
      pushAffectHistory({
        at: timestamp,
        action: existing ? "updated" : "created",
        source,
        affectId: record.id,
        owner: record.owner,
        targetType: record.targetType,
        ...(record.targetId ? { targetId: record.targetId } : {}),
        revision: record.revision,
      });
      state.updatedAt = timestamp;
      await persist();
      if (maxAffectWritesPerMinute > 0) {
        const recent = (affectWriteWindow.get(owner) || []).filter((at) => at > timestamp - 60000);
        recent.push(timestamp);
        affectWriteWindow.set(owner, recent);
      }
      return { record: structuredClone(record), created: !existing };
    });
  }

  async function listAffect(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const timestamp = now();
      return state.affect
        .filter((record) => {
          if (opt.includeExpired !== true && Number.isFinite(record.expiresAt) && record.expiresAt <= timestamp) return false;
          if (typeof opt.owner === "string" && record.owner !== opt.owner) return false;
          if (typeof opt.sessionId === "string" && (record.sessionId || "") !== opt.sessionId) return false;
          if (typeof opt.targetId === "string" && (record.targetId || "") !== opt.targetId) return false;
          if (typeof opt.targetType === "string" && record.targetType !== opt.targetType) return false;
          return true;
        })
        .sort((a, b) => (b.salience || 0) - (a.salience || 0) || (b.updatedAt || 0) - (a.updatedAt || 0))
        .map((record) => structuredClone(record));
    });
  }

  async function forgetAffect(id, options) {
    return serialWrite(async () => {
      await ensureLoaded();
      if (typeof id !== "string" || id === "") throw new MemoryCoreError("affect id is required", "INVALID_ID");
      const index = state.affect.findIndex((record) => record.id === id);
      if (index < 0) return null;
      const [removed] = state.affect.splice(index, 1);
      const timestamp = now();
      const source = normalizeAffectSource(options && options.source) || "unknown";
      pushAffectHistory({
        at: timestamp,
        action: "forgotten",
        source,
        affectId: removed.id,
        owner: removed.owner,
        targetType: removed.targetType,
        ...(removed.targetId ? { targetId: removed.targetId } : {}),
        ...(Number.isInteger(removed.revision) && removed.revision > 0 ? { revision: removed.revision } : {}),
      });
      state.updatedAt = timestamp;
      await persist();
      return structuredClone(removed);
    });
  }

  async function clearAffect(options) {
    return serialWrite(async () => {
      await ensureLoaded();
      const opt = options || {};
      const timestamp = now();
      const hasFilter = typeof opt.owner === "string" || typeof opt.sessionId === "string" || typeof opt.targetId === "string" || typeof opt.targetType === "string" || opt.expiredOnly === true;
      if (opt.all !== true && !hasFilter) throw new MemoryCoreError("clearAffect requires all:true or a filter", "INVALID_INPUT");
      const before = state.affect.length;
      const filtered = state.affect.filter((record) => {
        if (opt.all === true) return false;
        if (opt.expiredOnly === true && !(Number.isFinite(record.expiresAt) && record.expiresAt <= timestamp)) return true;
        if (typeof opt.owner === "string" && record.owner !== opt.owner) return true;
        if (typeof opt.sessionId === "string" && (record.sessionId || "") !== opt.sessionId) return true;
        if (typeof opt.targetId === "string" && (record.targetId || "") !== opt.targetId) return true;
        if (typeof opt.targetType === "string" && record.targetType !== opt.targetType) return true;
        return false;
      });
      const removed = before - filtered.length;
      let snapshotPath = null;
      if (removed > 0) {
        snapshotPath = await snapshotBefore("pre-clear-affect");
        state.affect = filtered;
        const owner = typeof opt.owner === "string" ? normalizeAffectOwner(opt.owner) : "";
        pushAffectHistory({
          at: timestamp,
          action: "cleared",
          source: normalizeAffectSource(opt.source) || "unknown",
          removed,
          ...(owner !== "" ? { owner } : {}),
          ...(AFFECT_TARGET_TYPES.includes(opt.targetType) ? { targetType: opt.targetType } : {}),
          ...(typeof opt.targetId === "string" && opt.targetId !== "" ? { targetId: opt.targetId.slice(0, 200) } : {}),
        });
        state.updatedAt = timestamp;
        await persist();
      } else {
        state.affect = filtered;
      }
      return { removed, remaining: state.affect.length, ...(snapshotPath ? { snapshotPath } : {}) };
    });
  }

  async function getAffectHistory(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const limit = Number.isInteger(opt.limit) ? Math.max(1, Math.min(500, opt.limit)) : 50;
      return structuredClone((state.affectHistory || []).slice(-limit));
    });
  }

  async function clearAffectHistory(options) {
    return serialWrite(async () => {
      await ensureLoaded();
      const opt = options || {};
      const before = Number.isFinite(opt.before) ? opt.before : null;
      const previous = state.affectHistory.length;
      const nextHistory = before === null ? [] : state.affectHistory.filter((event) => event.at >= before);
      const removed = previous - nextHistory.length;
      let snapshotPath = null;
      if (removed > 0) {
        snapshotPath = await snapshotBefore("pre-clear-affect-history");
        state.affectHistory = nextHistory;
        state.updatedAt = now();
        await persist();
      }
      return { removed, remaining: state.affectHistory.length, ...(snapshotPath ? { snapshotPath } : {}) };
    });
  }

  async function getAffectSummary() {
    return serial(async () => {
      await ensureLoaded();
      const timestamp = now();
      let active = 0;
      let expired = 0;
      const byOwner = {};
      for (const record of state.affect) {
        if (Number.isFinite(record.expiresAt) && record.expiresAt <= timestamp) { expired += 1; continue; }
        active += 1;
        byOwner[record.owner] = (byOwner[record.owner] || 0) + 1;
      }
      return { total: state.affect.length, active, expired, byOwner, limit: maxAffectPerOwner };
    });
  }

  async function forgetEpisode(id) {
    return serialWrite(async () => {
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
    return serialWrite(async () => {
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
          duplicate.evidence = mergeEvidence(duplicate.evidence, Array.isArray(item.evidence) ? item.evidence : []);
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
    return serialWrite(async () => {
      await ensureLoaded();
      const opt = options || {};
      const timestamp = now();
      let removed = 0;
      let removedIds = [];
      if (opt.all === true) {
        removed = state.trash.length;
        removedIds = state.trash.map((record) => record.item && record.item.id).filter(Boolean);
        state.trash = [];
      } else if (opt.expiredOnly === true) {
        const before = state.trash.length;
        const kept = [];
        for (const record of state.trash) {
          if ((record.expiresAt || 0) > timestamp) kept.push(record);
          else if (record.item && record.item.id) removedIds.push(record.item.id);
        }
        state.trash = kept;
        removed = before - state.trash.length;
      } else {
        throw new MemoryCoreError("purgeTrash requires all:true or expiredOnly:true", "INVALID_INPUT");
      }
      removeAffectForMemories(removedIds);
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
      const needle = query.trim() === "" ? "" : normalizeKey(query);
      if (query.trim() !== "") {
        entries = entries.map((entry) => ({
          entry,
          score: scoreText(entrySearchText(entry), query, tokens, (timestamp - (entry.updatedAt || 0)) / 86400000, entry.importance || 3, entry.pinned === true, needle),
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

  function recallReasons(entry, query, tokens, timestamp, normalizedQuery) {
    const reasons = [];
    const haystack = entrySearchText(entry);
    const needle = normalizedQuery !== undefined ? normalizedQuery : normalizeKey(query);
    if (needle !== "" && haystack.includes(needle)) reasons.push("exact phrase");
    const matched = tokens.filter((token) => haystack.includes(token));
    if (matched.length > 0) reasons.push("matched: " + matched.slice(0, 8).join(", "));
    if (entry.pinned) reasons.push("pinned");
    reasons.push("importance " + (entry.importance || 3));
    if (entry.feedback && entry.feedback.helpful > 0) reasons.push("helpful feedback " + entry.feedback.helpful);
    if (entry.feedback && entry.feedback.notHelpful > 0) reasons.push("not-helpful feedback " + entry.feedback.notHelpful);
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
      const needle = query.trim() === "" ? "" : normalizeKey(query);
      const scored = entries.map((entry) => {
        const lexicalScore = query.trim() === "" ? 0 : scoreText(entrySearchText(entry), query, tokens, (timestamp - (entry.updatedAt || 0)) / 86400000, entry.importance || 3, entry.pinned === true, needle);
        return {
          entry,
          lexicalScore,
          score: lexicalScore + feedbackBoost(entry),
          reasons: recallReasons(entry, query, tokens, timestamp, needle),
        };
      }).filter((item) => query.trim() === "" || item.lexicalScore > 0);
      scored.sort((a, b) => (query.trim() === "" ? compareDefault(a.entry, b.entry) : (b.score - a.score || compareDefault(a.entry, b.entry))));
      const byId = new Map(scored.map((item) => [item.entry.id, item]));
      const chosen = [];
      const seen = new Set();
      const push = (item) => { if (item && chosen.length < limit && !seen.has(item.entry.id)) { seen.add(item.entry.id); chosen.push(item); } };
      if (includePinned) {
        const pinned = entries.filter((entry) => entry.pinned === true).sort(compareDefault).slice(0, Math.min(2, limit));
        for (const entry of pinned) push(byId.get(entry.id) || { entry, score: 0, reasons: recallReasons(entry, query, tokens, timestamp, needle) });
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

  async function recallHybrid(options) {
    const opt = options || {};
    const query = typeof opt.query === "string" ? opt.query : "";
    const limit = Number.isInteger(opt.limit) ? Math.max(1, Math.min(20, opt.limit)) : 5;
    const vectorWeight = Number.isFinite(opt.vectorWeight) ? Math.max(0, Math.min(1, opt.vectorWeight)) : 0.35;
    if (query.trim() === "") {
      const rows = await recallDetailed({ ...opt, limit });
      return rows.map((row) => ({ ...row, lexicalScore: row.score, vectorScore: null, hybrid: false }));
    }
    let queryVector = Array.isArray(opt.queryVector) ? opt.queryVector : null;
    let embedError = null;
    const embed = typeof opt.embed === "function" ? opt.embed : defaultEmbed;
    if (!queryVector && embed) {
      try {
        const vector = await embed(query);
        if (Array.isArray(vector)) queryVector = vector;
      } catch (error) {
        embedError = error instanceof Error ? error.message : String(error);
      }
    }
    if (!queryVector) {
      const rows = await recallDetailed({ ...opt, limit });
      return rows.map((row) => ({ ...row, lexicalScore: row.score, vectorScore: null, hybrid: false, ...(embedError ? { embeddingError: embedError } : {}) }));
    }
    const entries = await list({
      statuses: ["active"],
      ...(opt.scope !== undefined ? { scope: opt.scope } : {}),
      ...(opt.scopes !== undefined ? { scopes: opt.scopes } : {}),
      ...(opt.kinds !== undefined ? { kinds: opt.kinds } : {}),
      limit: 200,
    });
    const tokens = tokensOf(query);
    const needle = query.trim() === "" ? "" : normalizeKey(query);
    const timestamp = now();
    const minVectorSimilarity = Number.isFinite(opt.minVectorSimilarity) ? Math.max(-1, Math.min(1, opt.minVectorSimilarity)) : 0.2;
    const vectorSource = opt.vectors && typeof opt.vectors === "object" ? opt.vectors : null;
    const rows = [];
    for (const entry of entries) {
      if (opt.signal && opt.signal.aborted) throw new Error("memory recall cancelled");
      let vector = null;
      if (vectorSource) vector = vectorSource instanceof Map ? vectorSource.get(entry.id) : vectorSource[entry.id];
      if (!vector && Array.isArray(entry.embedding)) vector = entry.embedding;
      if (!vector && embed) {
        try { vector = await embed(entrySearchText(entry)); } catch (error) { if (!embedError) embedError = error instanceof Error ? error.message : String(error); }
      }
      const lexicalBase = scoreText(entrySearchText(entry), query, tokens, (timestamp - (entry.updatedAt || 0)) / 86400000, entry.importance || 3, entry.pinned === true, needle);
      const lexicalScore = Math.max(0, lexicalBase + feedbackBoost(entry));
      const vectorScore = vector ? cosineSimilarity(queryVector, vector) : null;
      if (lexicalBase <= 0 && (vectorScore === null || vectorScore < minVectorSimilarity)) continue;
      const score = combineHybridScore(lexicalScore, vectorScore === null ? 0 : vectorScore, vectorWeight);
      const reasons = recallReasons(entry, query, tokens, timestamp, needle);
      if (vectorScore !== null) reasons.push("vector " + vectorScore.toFixed(3));
      rows.push({ entry, score, lexicalScore, vectorScore, reasons });
    }
    rows.sort((a, b) => b.score - a.score || compareDefault(a.entry, b.entry));
    return rows.slice(0, limit).map((row) => ({
      entry: toPublicEntry(row.entry),
      score: Math.round(row.score * 100) / 100,
      lexicalScore: Math.round(row.lexicalScore * 100) / 100,
      vectorScore: row.vectorScore === null ? null : Math.round(row.vectorScore * 100) / 100,
      hybrid: row.vectorScore !== null,
      reasons: row.reasons,
      ...(embedError ? { embeddingError: embedError } : {}),
    }));
  }

  async function detectConflicts(options) {
    return serial(async () => {
      await ensureLoaded();
      const opt = options || {};
      const limit = Number.isInteger(opt.limit) ? Math.max(1, Math.min(50, opt.limit)) : 20;
      const includeArchived = opt.includeArchived === true;
      const active = visibleEntries(state.entries).filter((entry) => entry.status === "active" || (includeArchived && entry.status === "archived")).slice(0, 200);
      const timestamp = now();
      const proposals = [];
      const priority = { opposite: 0, different_value: 1, near_duplicate: 2, overlap: 3 };
      for (let i = 0; i < active.length; i += 1) {
        for (let j = i + 1; j < active.length; j += 1) {
          const left = active[i];
          const right = active[j];
          if (left.scope !== right.scope || left.kind !== right.kind) continue;
          const comparison = compareMemoryTexts(left, right);
          if (!comparison) continue;
          const newer = (right.updatedAt || 0) >= (left.updatedAt || 0) ? right : left;
          let suggestedText = newer.text;
          if (comparison.kind === "overlap") {
            const combined = left.text + "；" + right.text;
            if (combined.length <= 2000) suggestedText = combined;
          }
          proposals.push({
            id: conflictProposalId([left.id, right.id], comparison.kind),
            type: comparison.kind,
            entryIds: [left.id, right.id],
            similarity: Math.round(comparison.similarity * 100) / 100,
            suggestedText,
            createdAt: timestamp,
          });
        }
      }
      proposals.sort((a, b) => (priority[a.type] - priority[b.type]) || (b.similarity - a.similarity) || (b.createdAt - a.createdAt));
      return { proposals: proposals.slice(0, limit), scanned: active.length, generatedAt: timestamp };
    });
  }

  async function createConsolidationCandidate(entryIds, options) {
    return serialWrite(async () => {
      await ensureLoaded();
      const opt = options || {};
      const ids = Array.isArray(entryIds) ? [...new Set(entryIds.filter((id) => typeof id === "string" && id !== ""))] : [];
      if (ids.length < 2 || ids.length > 6) throw new MemoryCoreError("consolidation requires 2-6 memory ids", "INVALID_INPUT");
      const entries = ids.map((id) => findEntry(id));
      if (entries.some((entry) => !entry)) throw new MemoryCoreError("one or more consolidation memories were not found", "NOT_FOUND");
      if (entries.some((entry) => entry.status === "archived")) throw new MemoryCoreError("archived memories cannot be consolidated", "INVALID_INPUT");
      const scope = entries[0].scope;
      if (entries.some((entry) => entry.scope !== scope)) throw new MemoryCoreError("consolidation memories must share a scope", "INVALID_SCOPE");
      const kind = normalizeKind(opt.kind, entries[0].kind);
      let text;
      if (opt.text !== undefined) {
        text = redactSensitive(opt.text).text;
        if (text === "" || text.length > 2000) throw new MemoryCoreError("consolidation text must be 1-2000 characters", "INVALID_TEXT");
      } else {
        text = entries.map((entry) => entry.text).join("；");
        if (text.length > 2000) text = text.slice(0, 1999) + "…";
        text = redactSensitive(text).text;
      }
      const timestamp = now();
      const derivedEvidence = mergeEvidence([], [
        ...entries.flatMap((entry) => entry.evidence || []),
        ...entries.map((entry) => ({ source: "memory", refId: entry.id, title: clipString(entry.text, 200), quote: clipString(entry.text, 500), time: entry.updatedAt })),
      ]);
      const key = normalizeKey(text);
      const existing = state.entries.find((entry) => !ids.includes(entry.id) && (entry.status === "active" || entry.status === "candidate") && entry.scope === scope && normalizeKey(entry.text) === key);
      if (existing) {
        existing.tags = normalizeTags([...(existing.tags || []), ...entries.flatMap((entry) => entry.tags || [])]);
        existing.sources = mergeSources(existing.sources, [...entries.flatMap((entry) => entry.sources || []), { note: "Consolidation of " + ids.join(", ") }]);
        existing.evidence = mergeEvidence(existing.evidence, derivedEvidence);
        existing.consolidates = [...new Set([...(existing.consolidates || []), ...ids])].slice(0, 8);
        existing.updatedAt = timestamp;
        state.updatedAt = timestamp;
        await persist();
        return { entry: toPublicEntry(existing), created: false, reused: true };
      }
      let importance = Math.max(...entries.map((entry) => entry.importance || 3));
      if (opt.importance !== undefined) importance = normalizeImportance(opt.importance, importance);
      const entry = {
        id: "mem_" + randomUUID(),
        text,
        kind,
        scope,
        tags: normalizeTags([...entries.flatMap((item) => item.tags || []), ...(Array.isArray(opt.tags) ? opt.tags : [])]),
        importance,
        pinned: false,
        status: "candidate",
        sources: mergeSources([], [...entries.flatMap((item) => item.sources || []), { note: "Consolidation of " + ids.join(", ") }]),
        evidence: derivedEvidence,
        consolidates: ids,
        createdAt: timestamp,
        updatedAt: timestamp,
        lastConfirmedAt: null,
      };
      state.entries.push(entry);
      state.updatedAt = timestamp;
      await persist();
      return { entry: toPublicEntry(entry), created: true };
    });
  }

  async function applyLifecycle(options) {
    return serialWrite(async () => {
      await ensureLoaded();
      const opt = options || {};
      const timestamp = now();
      const archiveDays = Number.isFinite(opt.archiveDays) ? Math.max(0, Math.min(3650, Math.floor(opt.archiveDays))) : staleAfterDays;
      const purgeExpired = opt.purgeExpiredTrash !== false;
      let purgedTrash = 0;
      if (purgeExpired) {
        const before = state.trash.length;
        state.trash = state.trash.filter((record) => (record.expiresAt || 0) > timestamp);
        purgedTrash = before - state.trash.length;
      }
      let archived = 0;
      const archivedIds = [];
      if (archiveDays > 0) {
        const cutoff = timestamp - archiveDays * 24 * 60 * 60 * 1000;
        for (const entry of state.entries) {
          if (entry.status === "active" && entry.pinned !== true && (entry.updatedAt || 0) < cutoff) {
            entry.status = "archived";
            entry.archivedAt = timestamp;
            entry.updatedAt = timestamp;
            archived += 1;
            archivedIds.push(entry.id);
          }
        }
      }
      if (purgedTrash > 0 || archived > 0) {
        state.updatedAt = timestamp;
        await persist();
      }
      return { purgedTrash, archived, archivedIds, archiveDays, generatedAt: timestamp };
    });
  }

  async function stats() {
    return serial(async () => {
      await ensureLoaded();
      const entries = visibleEntries(state.entries);
      const episodes = state.episodes.filter((episode) => !isPetExcluded(episode.petId));
      const timestamp = now();
      const result = { total: entries.length, active: 0, candidate: 0, archived: 0, pinned: 0, episodes: episodes.length, hiddenByExclusion: state.entries.length - entries.length, hiddenEpisodes: state.episodes.length - episodes.length, trash: state.trash.length, trashEntries: state.trash.filter((record) => record.kind === "entry").length, trashEpisodes: state.trash.filter((record) => record.kind === "episode").length, trashExpired: state.trash.filter((record) => (record.expiresAt || 0) <= timestamp).length };
      result.feedbackHelpful = 0;
      result.feedbackNotHelpful = 0;
      result.sourceFeedbackHelpful = 0;
      result.sourceFeedbackNotHelpful = 0;
      result.sourceFeedback = structuredClone(state.sourceFeedback || {});
      for (const record of Object.values(state.sourceFeedback || {})) {
        if (!record || typeof record !== "object") continue;
        result.sourceFeedbackHelpful += Math.max(0, Number(record.helpful) || 0);
        result.sourceFeedbackNotHelpful += Math.max(0, Number(record.notHelpful) || 0);
      }
      for (const entry of entries) {
        result[entry.status] = (result[entry.status] || 0) + 1;
        if (entry.status === "active" && entry.pinned) result.pinned += 1;
        if (entry.feedback && typeof entry.feedback === "object") {
          result.feedbackHelpful += Math.max(0, Number(entry.feedback.helpful) || 0);
          result.feedbackNotHelpful += Math.max(0, Number(entry.feedback.notHelpful) || 0);
        }
      }
      return result;
    });
  }

  async function recordEpisode(turn) {
    return serialWrite(async () => {
      await ensureLoaded();
      if (!turn || typeof turn !== "object") throw new MemoryCoreError("episode turn must be an object", "INVALID_INPUT");
      const petId = typeof turn.petId === "string" ? turn.petId.trim().slice(0, 100) : "";
      if (petId === "") throw new MemoryCoreError("episode petId is required", "INVALID_PET");
      if (isPetExcluded(petId)) return { episode: null, created: false, skipped: true, reason: "excluded_pet" };
      const timestamp = Number.isFinite(turn.ts) ? Math.trunc(turn.ts) : now();
      const existing = state.episodes.find((episode) => episode.petId === petId && episode.ts === timestamp);
      if (existing) return { episode: structuredClone(existing), created: false };
      const safeUser = redactSensitive(turn.userText);
      const safeReply = redactSensitive(turn.replyText);
      const episode = {
        id: "ep_" + randomUUID(),
        petId,
        scope: "pet:" + petId,
        userText: clipTextForEpisode(safeUser.text, 4000),
        replyText: clipTextForEpisode(safeReply.text, 4000),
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
      return { episode: structuredClone(episode), created: true, ...(safeUser.redacted || safeReply.redacted ? { redacted: true } : {}) };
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
      const needle = normalizeKey(query);
      const timestamp = now();
      return episodes.map((episode) => ({
        episode,
        score: scoreText(episodeText(episode), query, tokens, episodeRecency(episode, timestamp), 3, false, needle),
      })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || (b.episode.ts || 0) - (a.episode.ts || 0)).slice(0, limit).map((item) => structuredClone(item.episode));
    });
  }

  async function bulkReviewCandidates(decision) {
    return serialWrite(async () => {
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
        for (const entry of candidates) {
          if (state.entries.includes(entry)) retireConsolidated(entry, timestamp);
        }
      } else {
        const ids = new Set(candidates.map((entry) => entry.id));
        for (const entry of candidates) state.trash.push({ kind: "entry", item: entry, deletedAt: timestamp, expiresAt: timestamp + trashRetentionMs });
        state.entries = state.entries.filter((entry) => !ids.has(entry.id));
        removeAffectForMemories([...ids]);
        state.trash = state.trash.slice(-500);
      }
      state.updatedAt = timestamp;
      await persist();
      return { decision, count: candidates.length };
    });
  }

  async function writeSnapshot(label, snapshotState) {
    const directory = path.join(path.dirname(filePath), path.basename(filePath, path.extname(filePath)) + "-snapshots");
    await fs.mkdir(directory, { recursive: true });
    const stamp = new Date(now()).toISOString().replace(/[:.]/g, "-");
    const safeLabel = String(label || "snapshot").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "snapshot";
    const target = path.join(directory, "memories-" + stamp + "-" + safeLabel + ".json");
    await fs.writeFile(target, JSON.stringify(snapshotState || state, null, 2), "utf8");
    try {
      const files = (await fs.readdir(directory)).filter((name) => name.startsWith("memories-") && name.endsWith(".json")).sort();
      for (const name of files.slice(0, Math.max(0, files.length - 20))) await fs.rm(path.join(directory, name), { force: true });
    } catch { /* snapshot retention is best-effort */ }
    return target;
  }

  async function snapshotBefore(label, snapshotState) {
    try {
      return await writeSnapshot(label, snapshotState);
    } catch (error) {
      if (log && typeof log.warn === "function") log.warn("[memory-book] snapshot " + label + " failed: " + (error && error.message ? error.message : String(error)));
      return null;
    }
  }

  async function createSnapshot(label) {
    return serialWrite(async () => {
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
        sourceFeedback: structuredClone(state.sourceFeedback || {}),
        affect: structuredClone(state.affect || []),
        affectHistory: structuredClone(state.affectHistory || []),
      };
      if (opt.includeTrash === true) data.trash = structuredClone(state.trash);
      return data;
    });
  }

  async function importData(payload, options) {
    return serialWrite(async () => {
      await ensureLoaded();
      if (!payload || typeof payload !== "object" || !Array.isArray(payload.entries)) throw new MemoryCoreError("import data must contain an entries array", "INVALID_IMPORT");
      if (payload.format !== undefined && payload.format !== "memory-book-export") throw new MemoryCoreError("unsupported import format", "INVALID_IMPORT");
      const opt = options || {};
      const mode = opt.mode === "replace" ? "replace" : "merge";
      const imported = sanitizeLoaded({
        entries: payload.entries,
        episodes: Array.isArray(payload.episodes) ? payload.episodes : [],
        exclusions: payload.exclusions,
        sourceFeedback: payload.sourceFeedback,
        affect: payload.affect,
        affectHistory: payload.affectHistory,
        trash: [],
      });
      const timestamp = now();
      const snapshotPath = opt.snapshot === false ? null : await writeSnapshot("pre-import-" + mode);
      const counts = { entries: { added: 0, merged: 0, skipped: 0 }, episodes: { added: 0, skipped: 0 }, affect: { added: 0, skipped: 0 } };
      if (mode === "replace") {
        state.entries = imported.entries;
        state.episodes = imported.episodes;
        state.exclusions = imported.exclusions;
        state.sourceFeedback = imported.sourceFeedback;
        state.affect = imported.affect;
        state.affectHistory = imported.affectHistory;
        counts.entries.added = state.entries.length;
        counts.episodes.added = state.episodes.length;
        counts.affect.added = state.affect.length;
      } else {
        for (const incoming of imported.entries) {
          if (state.entries.some((entry) => entry.id === incoming.id)) { counts.entries.skipped += 1; continue; }
          const duplicate = state.entries.find((entry) => entry.scope === incoming.scope && (entry.status === "active" || entry.status === "candidate") && normalizeKey(entry.text) === normalizeKey(incoming.text));
          if (duplicate) {
            duplicate.tags = normalizeTags([...(duplicate.tags || []), ...(incoming.tags || [])]);
            duplicate.importance = Math.max(duplicate.importance || 1, incoming.importance || 1);
            duplicate.pinned = duplicate.pinned === true || incoming.pinned === true;
            duplicate.sources = mergeSources(duplicate.sources, incoming.sources || []);
            duplicate.evidence = mergeEvidence(duplicate.evidence, incoming.evidence || []);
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
        const affectKeys = new Set(state.affect.map((record) => JSON.stringify([record.owner, record.sessionId || "", record.targetType, record.targetId || ""])));
        for (const incoming of imported.affect) {
          const key = JSON.stringify([incoming.owner, incoming.sessionId || "", incoming.targetType, incoming.targetId || ""]);
          if (state.affect.some((record) => record.id === incoming.id) || affectKeys.has(key)) { counts.affect.skipped += 1; continue; }
          state.affect.push(incoming);
          affectKeys.add(key);
          counts.affect.added += 1;
        }
        state.affect = state.affect.slice(-1000);
        const historyById = new Map([...state.affectHistory, ...imported.affectHistory].map((event) => [event.id, event]));
        const mergedHistory = [...historyById.values()].sort((a, b) => a.at - b.at);
        state.affectHistory = maxAffectHistory === 0 ? [] : mergedHistory.slice(-maxAffectHistory);
        state.exclusions.sessions = [...new Set([...state.exclusions.sessions, ...imported.exclusions.sessions])];
        state.exclusions.pets = state.exclusions.pets.includes("*") || imported.exclusions.pets.includes("*")
          ? ["*"]
          : [...new Set([...state.exclusions.pets, ...imported.exclusions.pets])];
        for (const [source, record] of Object.entries(imported.sourceFeedback)) {
          const existing = state.sourceFeedback[source] || { helpful: 0, notHelpful: 0, lastAt: null };
          state.sourceFeedback[source] = {
            helpful: Math.min(1000, existing.helpful + record.helpful),
            notHelpful: Math.min(1000, existing.notHelpful + record.notHelpful),
            lastAt: Math.max(existing.lastAt || 0, record.lastAt || 0) || null,
          };
        }
      }
      pushAffectHistory({ at: timestamp, action: "imported", source: "import", count: counts.affect.added, mode });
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
    return serialWrite(async () => {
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
      if (kind === "session" && excluded && Array.isArray(state.affect)) {
        const beforeAffect = state.affect.length;
        state.affect = state.affect.filter((record) => record.sessionId !== value && !(record.targetType === "session" && record.targetId === value));
        const removedAffect = beforeAffect - state.affect.length;
        if (removedAffect > 0) pushAffectHistory({ action: "cascade", source: "cascade", removed: removedAffect });
      }
      state.updatedAt = now();
      await persist();
      return { sessions: state.exclusions.sessions.slice(), pets: state.exclusions.pets.slice() };
    });
  }

  return Object.freeze({
    filePath,
    affectFilePath,
    remember,
    update,
    forget,
    forgetEpisode,
    get,
    list,
    search,
    recall,
    recallDetailed,
    recallHybrid,
    recordFeedback,
    recordSourceFeedback,
    getSourceFeedback,
    getProvenance,
    markAffect,
    listAffect,
    forgetAffect,
    clearAffect,
    getAffectSummary,
    getAffectHistory,
    clearAffectHistory,
    detectConflicts,
    createConsolidationCandidate,
    applyLifecycle,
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
    staleAfterDays,
    maxAffectPerOwner,
    maxAffectHistory,
    maxAffectWritesPerMinute,
  });
}
