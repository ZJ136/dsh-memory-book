/**
 * Read-only unified-source adapters for Memory Book.
 *
 * Workspace text search and Timeline task-tree replay never persist anything.
 * Both are bounded and safe to call with a user-supplied literal query.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { tokenizeMemoryQuery } from "./memory-core.js";

const SKIPPED_DIRECTORIES = new Set([
  "node_modules", "dist", "build", "coverage", "out", "target", "vendor",
  "__pycache__", ".git", ".hg", ".svn", ".next", ".nuxt", ".cache",
  ".parcel-cache", ".turbo", ".venv", "venv", ".pnpm-store", ".yarn",
]);

export const WORKSPACE_TEXT_EXTENSIONS = Object.freeze(new Set([
  ".md", ".mdx", ".txt", ".json", ".jsonc", ".jsonl", ".yaml", ".yml",
  ".toml", ".csv", ".tsv", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
  ".py", ".rs", ".go", ".java", ".cs", ".c", ".h", ".cpp", ".hpp",
  ".css", ".scss", ".html", ".vue", ".svelte", ".sh", ".ps1", ".sql",
  ".xml", ".graphql", ".gql",
]));
export const WORKSPACE_MAX_FILE_BYTES = 256 * 1024;
export const WORKSPACE_DEFAULT_MAX_FILES = 1600;

export function normalizeSourceQuery(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function scoreSourceText(haystack, query, tokens) {
  const text = String(haystack ?? "").toLowerCase();
  const needle = normalizeSourceQuery(query);
  if (needle === "") return 0;
  const list = Array.isArray(tokens) ? tokens : tokenizeMemoryQuery(query);
  let score = text.includes(needle) ? 40 : 0;
  let hits = 0;
  for (const token of list) {
    if (token !== "" && text.includes(token)) hits += 1;
  }
  if (hits > 0) score += Math.min(1, hits / Math.max(1, list.length)) * 30;
  return score;
}

function makeSnippet(text, query, max = 260) {
  const value = String(text ?? "");
  if (value === "") return "";
  const lower = value.toLowerCase();
  const needle = normalizeSourceQuery(query);
  let at = needle === "" ? -1 : lower.indexOf(needle);
  if (at < 0) {
    for (const token of tokenizeMemoryQuery(query)) {
      at = lower.indexOf(token);
      if (at >= 0) break;
    }
  }
  if (at < 0) at = 0;
  const start = Math.max(0, at - Math.floor(max / 3));
  const end = Math.min(value.length, start + max);
  const body = value.slice(start, end).replace(/\s+/g, " ").trim();
  return (start > 0 ? "…" : "") + body + (end < value.length ? "…" : "");
}

function lineNumberAt(text, at) {
  if (at <= 0) return 1;
  let line = 1;
  for (let i = 0; i < at; i += 1) if (text.charCodeAt(i) === 10) line += 1;
  return line;
}

function firstMatchIndex(text, query) {
  const lower = text.toLowerCase();
  const needle = normalizeSourceQuery(query);
  let at = needle === "" ? -1 : lower.indexOf(needle);
  if (at >= 0) return at;
  for (const token of tokenizeMemoryQuery(query)) {
    at = lower.indexOf(token);
    if (at >= 0) return at;
  }
  return -1;
}

/**
 * Search text files below one session's working directory.
 * Symlinks, hidden entries, dependency/build output, binaries, and oversized
 * files are skipped. The traversal is bounded by maxFiles and maxDepth.
 */
export async function searchWorkspaceFiles(root, query, options = {}) {
  const tokens = tokenizeMemoryQuery(query);
  if (tokens.length === 0 && normalizeSourceQuery(query) === "") {
    return { items: [], scanned: 0, totalMatches: 0, truncated: false };
  }
  if (typeof root !== "string" || root.trim() === "") throw new Error("workspace root is required");
  const absoluteRoot = path.resolve(root);
  const rootStat = await fs.stat(absoluteRoot);
  if (!rootStat.isDirectory()) throw new Error("workspace root is not a directory");

  const limit = Number.isInteger(options.limit) ? Math.max(1, Math.min(20, options.limit)) : 8;
  const maxFiles = Number.isInteger(options.maxFiles) ? Math.max(100, Math.min(5000, options.maxFiles)) : WORKSPACE_DEFAULT_MAX_FILES;
  const maxDepth = Number.isInteger(options.maxDepth) ? Math.max(1, Math.min(12, options.maxDepth)) : 6;
  const signal = options.signal;
  const files = [];
  let truncated = false;

  async function walk(directory, depth) {
    if (signal && signal.aborted) throw new Error("workspace search cancelled");
    if (files.length >= maxFiles) { truncated = true; return; }
    let entries;
    try { entries = await fs.readdir(directory, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (files.length >= maxFiles) { truncated = true; return; }
      if (signal && signal.aborted) throw new Error("workspace search cancelled");
      if (entry.name.startsWith(".")) continue;
      const full = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (depth >= maxDepth || SKIPPED_DIRECTORIES.has(entry.name.toLowerCase())) continue;
        await walk(full, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!WORKSPACE_TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
      files.push(full);
    }
  }
  await walk(absoluteRoot, 0);

  const matches = [];
  let allMatches = 0;
  for (const file of files) {
    if (signal && signal.aborted) throw new Error("workspace search cancelled");
    let stat;
    try { stat = await fs.stat(file); } catch { continue; }
    if (!stat.isFile() || stat.size > (options.maxFileBytes || WORKSPACE_MAX_FILE_BYTES)) continue;
    let text;
    try { text = await fs.readFile(file, "utf8"); } catch { continue; }
    if (text.includes("\0")) continue;
    const relative = path.relative(absoluteRoot, file).split(path.sep).join("/");
    const score = scoreSourceText(text, query, tokens) + (scoreSourceText(relative, query, tokens) > 0 ? 5 : 0);
    if (score <= 0) continue;
    const at = firstMatchIndex(text, query);
    const line = at >= 0 ? lineNumberAt(text, at) : 1;
    const snippet = makeSnippet(text, query, 280);
    allMatches += 1;
    matches.push({
      source: "workspace",
      id: "workspace:" + relative + ":" + line,
      title: relative,
      snippet,
      time: stat.mtimeMs || null,
      score: Math.round(score * 100) / 100,
      meta: { path: relative, line, bytes: stat.size, modifiedAt: stat.mtimeMs || null },
    });
  }
  matches.sort((a, b) => b.score - a.score || (b.time || 0) - (a.time || 0) || a.title.localeCompare(b.title));
  return { items: matches.slice(0, limit), scanned: files.length, totalMatches: allMatches, truncated };
}

/**
 * Replay Timeline's public plugin records into the current task trees.
 * This intentionally ignores reports and discussions: the adapter exposes
 * current task planning data, not private Timeline internals.
 */
export function replayTimelineTrees(events) {
  const trees = new Map();
  const stagedImports = new Map();
  for (const event of Array.isArray(events) ? events : []) {
    if (!event || typeof event.type !== "string") continue;
    const data = event.data && typeof event.data === "object" ? event.data : {};
    if (event.type === "plugin:timeline/tree" || event.type === "plugin:timeline/import") {
      if (event.type === "plugin:timeline/import" && data.prepared === true) {
        if (typeof data.callId === "string") stagedImports.set(data.callId, data.tree);
        continue;
      }
      if (data.tree && typeof data.tree.id === "string") trees.set(data.tree.id, data.tree);
    } else if (event.type === "plugin:timeline/import-ready") {
      if (typeof data.callId === "string" && stagedImports.has(data.callId)) {
        const tree = stagedImports.get(data.callId);
        if (tree && typeof tree.id === "string") trees.set(tree.id, tree);
        stagedImports.delete(data.callId);
      }
    } else if (event.type === "plugin:timeline/remove") {
      if (typeof data.treeId === "string") trees.delete(data.treeId);
    }
  }
  return [...trees.values()];
}

export function searchTimelineTrees(trees, query, options = {}) {
  const tokens = tokenizeMemoryQuery(query);
  const needle = normalizeSourceQuery(query);
  if (needle === "") return [];
  const limit = Number.isInteger(options.limit) ? Math.max(1, Math.min(20, options.limit)) : 8;
  const items = [];
  for (const tree of Array.isArray(trees) ? trees : []) {
    if (!tree || typeof tree.id !== "string") continue;
    const treeTitle = typeof tree.title === "string" ? tree.title : "Timeline";
    const treeDescription = typeof tree.description === "string" ? tree.description : "";
    const treeScore = scoreSourceText(treeTitle + "\n" + treeDescription, query, tokens);
    if (treeScore > 0) {
      items.push({
        source: "timeline",
        id: "timeline:" + tree.id + ":tree",
        title: treeTitle,
        snippet: makeSnippet(treeDescription || treeTitle, query, 260),
        time: tree.lastTaskUpdate || tree.createdAt || null,
        score: Math.round(treeScore * 100) / 100,
        meta: { treeId: tree.id, treeTitle, kind: "tree", status: "tree" },
      });
    }
    for (const task of Array.isArray(tree.tasks) ? tree.tasks : []) {
      if (!task || typeof task.id !== "string") continue;
      const title = typeof task.title === "string" ? task.title : "Timeline task";
      const description = typeof task.description === "string" ? task.description : "";
      const note = typeof task.note === "string" ? task.note : "";
      const details = typeof task.details === "string" ? task.details : "";
      const score = scoreSourceText([title, description, note, details].join("\n"), query, tokens);
      if (score <= 0) continue;
      const fields = [description, note, details].filter(Boolean);
      const chosen = fields.find((value) => value.toLowerCase().includes(needle))
        || fields.find((value) => tokens.some((token) => value.toLowerCase().includes(token)))
        || title;
      items.push({
        source: "timeline",
        id: "timeline:" + tree.id + ":" + task.id,
        title,
        snippet: makeSnippet(chosen, query, 260),
        time: task.updatedAt || tree.lastTaskUpdate || tree.createdAt || null,
        score: Math.round(score * 100) / 100,
        meta: {
          treeId: tree.id,
          treeTitle,
          taskId: task.id,
          kind: "task",
          status: task.status || null,
          done: Array.isArray(task.done) ? task.done : null,
          parent: task.parent || null,
        },
      });
    }
  }
  items.sort((a, b) => b.score - a.score || (b.time || 0) - (a.time || 0) || a.title.localeCompare(b.title));
  return items.slice(0, limit);
}

export function searchTimelineEvents(events, query, options = {}) {
  return searchTimelineTrees(replayTimelineTrees(events), query, options);
}
