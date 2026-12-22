/**
 * Memory Hub: optional provider registration, per-agent read policies, and
 * routing over Memory Book's built-in sources plus caller-provided adapters.
 *
 * This module has no DSH dependency. The Host supplies baseSearch (the
 * built-in unified source search) and the policy config.
 */

export const BUILTIN_PROVIDER_IDS = Object.freeze(["memory", "episode", "session", "workspace", "timeline"]);
const BUILTIN_PROVIDERS = Object.freeze([
  { id: "memory", label: "Long-term memory", kind: "builtin", readOnly: true },
  { id: "episode", label: "Pet excerpts", kind: "builtin", readOnly: true },
  { id: "session", label: "Session text", kind: "builtin", readOnly: true },
  { id: "workspace", label: "Workspace files", kind: "builtin", readOnly: true },
  { id: "timeline", label: "Timeline", kind: "builtin", readOnly: true },
]);
const PROVIDER_ID = /^[a-z][a-z0-9_-]{0,39}$/;

function uniqueStrings(value) {
  if (!Array.isArray(value)) return null;
  const names = [...new Set(value.filter((item) => typeof item === "string" && item.trim() !== "").map((item) => item.trim()))];
  return names.length > 0 ? names : null;
}

function mergePolicy(target, rule) {
  if (!rule || typeof rule !== "object") return;
  if (Array.isArray(rule.sources)) {
    const sources = uniqueStrings(rule.sources);
    if (sources) target.sources = sources;
  }
  if (Number.isInteger(rule.maxResults)) target.maxResults = Math.max(1, Math.min(30, rule.maxResults));
  if (typeof rule.enabled === "boolean") target.enabled = rule.enabled;
}

function sourceFeedbackScore(feedback, source) {
  const record = feedback && feedback[source];
  if (!record || typeof record !== "object") return 0;
  const helpful = Math.max(0, Math.min(20, Number(record.helpful) || 0));
  const notHelpful = Math.max(0, Math.min(20, Number(record.notHelpful) || 0));
  return helpful - notHelpful;
}

function roundRobinBySource(items, limit, sourceFeedback) {
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.source)) groups.set(item.source, []);
    groups.get(item.source).push(item);
  }
  const order = [...groups.keys()];
  if (sourceFeedback && typeof sourceFeedback === "object") {
    order.sort((a, b) => sourceFeedbackScore(sourceFeedback, b) - sourceFeedbackScore(sourceFeedback, a));
  }
  const result = [];
  let index = 0;
  while (result.length < limit) {
    let added = false;
    for (const source of order) {
      const group = groups.get(source);
      if (group && index < group.length) {
        result.push(group[index]);
        added = true;
        if (result.length >= limit) break;
      }
    }
    if (!added) break;
    index += 1;
  }
  return result;
}

function normalizeProviderItem(item, provider, index) {
  if (!item || typeof item !== "object") return null;
  const title = typeof item.title === "string" && item.title.trim() !== "" ? item.title : (typeof item.text === "string" ? item.text.slice(0, 200) : provider.label);
  const snippet = typeof item.snippet === "string" ? item.snippet : (typeof item.text === "string" ? item.text : "");
  return {
    source: provider.id,
    id: typeof item.id === "string" && item.id !== "" ? item.id : provider.id + ":" + index,
    title,
    snippet,
    time: Number.isFinite(item.time) ? item.time : null,
    score: Number.isFinite(item.score) ? item.score : 0,
    ...(item.sessionId ? { sessionId: item.sessionId } : {}),
    meta: item.meta && typeof item.meta === "object" && !Array.isArray(item.meta) ? item.meta : {},
  };
}

/**
 * @param {object} options
 * @param {(payload: object) => Promise<object>} options.baseSearch built-in unified search
 * @param {object} [options.agentPolicies] flat policy map: default, preset:<name>, session:<id>
 * @param {() => Promise<object>|object} [options.sourceFeedback] optional source-level feedback map
 */
export function createMemoryHub(options = {}) {
  const baseSearch = typeof options.baseSearch === "function" ? options.baseSearch : null;
  const policies = options.agentPolicies && typeof options.agentPolicies === "object" && !Array.isArray(options.agentPolicies) ? options.agentPolicies : {};
  const providers = new Map();

  function registerProvider(definition) {
    if (!definition || typeof definition !== "object") throw new Error("memoryHub provider must be an object");
    if (typeof definition.id !== "string" || !PROVIDER_ID.test(definition.id)) throw new Error("memoryHub provider id must match [a-z][a-z0-9_-]{0,39}");
    if (BUILTIN_PROVIDER_IDS.includes(definition.id)) throw new Error("memoryHub provider id is reserved: " + definition.id);
    if (providers.has(definition.id)) throw new Error("memoryHub provider already registered: " + definition.id);
    if (typeof definition.recall !== "function") throw new Error("memoryHub provider must implement recall(query, options)");
    const provider = {
      id: definition.id,
      label: typeof definition.label === "string" && definition.label.trim() !== "" ? definition.label.trim().slice(0, 100) : definition.id,
      description: typeof definition.description === "string" ? definition.description.slice(0, 400) : "",
      readOnly: definition.readOnly !== false,
      recall: definition.recall,
      kind: "external",
    };
    providers.set(provider.id, provider);
    return () => { if (providers.get(provider.id) === provider) providers.delete(provider.id); };
  }

  function unregisterProvider(id) {
    return providers.delete(id);
  }

  function listProviders() {
    return [...BUILTIN_PROVIDERS, ...providers.values()].map((provider) => ({
      id: provider.id,
      label: provider.label,
      description: provider.description || "",
      kind: provider.kind || "external",
      readOnly: provider.readOnly !== false,
    }));
  }

  function policyFor(meta = {}) {
    const result = { enabled: true, sources: null, maxResults: null, applied: [] };
    if (policies.default) { mergePolicy(result, policies.default); result.applied.push("default"); }
    if (meta.agentPreset && policies["preset:" + meta.agentPreset]) {
      mergePolicy(result, policies["preset:" + meta.agentPreset]);
      result.applied.push("preset:" + meta.agentPreset);
    }
    if (meta.sessionId && policies["session:" + meta.sessionId]) {
      mergePolicy(result, policies["session:" + meta.sessionId]);
      result.applied.push("session:" + meta.sessionId);
    }
    return result;
  }

  async function search(payload, meta = {}) {
    const query = typeof payload.query === "string" ? payload.query.trim() : "";
    if (query === "") throw new Error("memoryHub search query must not be empty");
    const policy = policyFor(meta);
    const externalIds = [...providers.keys()];
    const allIds = [...BUILTIN_PROVIDER_IDS, ...externalIds];
    let requested = Array.isArray(payload.sources) && payload.sources.length > 0
      ? uniqueStrings(payload.sources) || []
      : allIds;
    if (policy.sources) requested = requested.filter((id) => policy.sources.includes(id));
    if (policy.enabled === false) requested = [];
    const requestedLimit = Number.isInteger(payload.limit) ? Math.max(1, Math.min(30, payload.limit)) : 20;
    const limit = policy.maxResults ? Math.min(requestedLimit, policy.maxResults) : requestedLimit;
    let sourceFeedback = {};
    if (typeof options.sourceFeedback === "function") {
      try {
        const value = await options.sourceFeedback();
        if (value && typeof value === "object" && !Array.isArray(value)) sourceFeedback = value;
      } catch { sourceFeedback = {}; }
    } else if (options.sourceFeedback && typeof options.sourceFeedback === "object" && !Array.isArray(options.sourceFeedback)) {
      sourceFeedback = options.sourceFeedback;
    }
    const builtinRequested = requested.filter((id) => BUILTIN_PROVIDER_IDS.includes(id));
    let base = { ok: true, items: [], counts: {}, sources: {}, errors: [], workspace: { scanned: 0, totalMatches: 0, truncated: false }, timelineTrees: 0, tookMs: 0 };
    if (builtinRequested.length > 0 && baseSearch) {
      base = await baseSearch({ ...payload, query, limit, sources: builtinRequested });
    }
    const items = Array.isArray(base.items) ? base.items.slice() : [];
    const sources = { ...(base.sources || {}) };
    const errors = Array.isArray(base.errors) ? base.errors.slice() : [];
    for (const id of requested) {
      const provider = providers.get(id);
      if (!provider) continue;
      try {
        const output = await provider.recall(query, {
          sessionId: meta.sessionId || payload.sessionId || "",
          agentPreset: meta.agentPreset || "",
          limit,
          signal: payload.signal,
        });
        const raw = Array.isArray(output) ? output : (output && Array.isArray(output.items) ? output.items : []);
        const normalized = raw.map((item, index) => normalizeProviderItem(item, provider, index)).filter(Boolean).slice(0, limit);
        items.push(...normalized);
        sources[id] = { available: true, count: normalized.length, external: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push({ source: id, error: message });
        sources[id] = { available: true, count: 0, external: true, error: message };
      }
    }
    const limited = roundRobinBySource(items, limit, sourceFeedback);
    const counts = {};
    for (const item of limited) counts[item.source] = (counts[item.source] || 0) + 1;
    for (const [id, source] of Object.entries(sources)) {
      if (source && typeof source === "object") {
        source.matched = source.matched === undefined ? source.count : source.matched;
        source.count = counts[id] || 0;
      }
    }
    return {
      ...base,
      ok: true,
      query,
      items: limited,
      counts,
      sources,
      errors,
      limit,
      policy: {
        enabled: policy.enabled,
        sources: policy.sources,
        maxResults: policy.maxResults,
        applied: policy.applied,
        agentPreset: meta.agentPreset || null,
        sessionId: meta.sessionId || null,
      },
      providers: listProviders(),
      sourceFeedback,
      tookMs: base.tookMs || 0,
    };
  }

  return { registerProvider, unregisterProvider, listProviders, policyFor, search };
}
