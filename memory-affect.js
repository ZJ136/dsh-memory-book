/**
 * Agent-facing facade for Memory Book's isolated affect partition.
 * Nothing here reads or writes factual memories; it only scopes affect markers.
 */

const OWNER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/;

function requireOwner(owner) {
  if (typeof owner !== "string" || !OWNER_PATTERN.test(owner.trim())) {
    throw new Error("affect owner must match [A-Za-z0-9][A-Za-z0-9_.:-]{0,79}");
  }
  return owner.trim();
}

export function ownerForAgentPreset(agentPreset) {
  const raw = typeof agentPreset === "string" && agentPreset.trim() !== "" ? agentPreset.trim() : "default";
  if (OWNER_PATTERN.test(raw)) return "persona:" + raw;
  const encoded = Buffer.from(raw, "utf8").toString("base64url").replace(/=+$/g, "").slice(0, 60);
  return "persona:preset-" + (encoded || "default");
}

export function ownerForPet(petId) {
  const raw = typeof petId === "string" ? petId.trim() : "";
  if (raw === "") return null;
  const owner = "pet:" + raw;
  return OWNER_PATTERN.test(owner) ? owner : null;
}

export function createAffectPolicyEngine(policies) {
  const map = policies && typeof policies === "object" && !Array.isArray(policies) ? policies : {};
  function apply(result, entry) {
    if (!entry || typeof entry !== "object") return;
    if (typeof entry.enabled === "boolean") { result.read = entry.enabled; result.write = entry.enabled; }
    if (typeof entry.read === "boolean") result.read = entry.read;
    if (typeof entry.write === "boolean") result.write = entry.write;
  }
  function policyFor(meta = {}) {
    const result = { read: true, write: true, applied: [] };
    if (map.default) { apply(result, map.default); result.applied.push("default"); }
    if (meta.agentPreset && map["preset:" + meta.agentPreset]) { apply(result, map["preset:" + meta.agentPreset]); result.applied.push("preset:" + meta.agentPreset); }
    if (meta.sessionId && map["session:" + meta.sessionId]) { apply(result, map["session:" + meta.sessionId]); result.applied.push("session:" + meta.sessionId); }
    return result;
  }
  return { policyFor };
}

export function createMemoryAffectService(core) {
  if (!core || typeof core.markAffect !== "function" || typeof core.listAffect !== "function" || typeof core.getAffectSummary !== "function") {
    throw new TypeError("createMemoryAffectService requires a Memory Book core with affect methods");
  }

  async function mark(input) {
    if (!input || typeof input !== "object") throw new Error("affect input must be an object");
    const owner = requireOwner(input.owner);
    return core.markAffect({ ...input, owner });
  }

  async function list(options = {}) {
    const owner = requireOwner(options.owner);
    return core.listAffect({ ...options, owner });
  }

  async function getContext(options = {}) {
    const owner = requireOwner(options.owner);
    const sessionId = typeof options.sessionId === "string" && options.sessionId !== "" ? options.sessionId : null;
    const records = await core.listAffect({
      owner,
      ...(typeof options.targetId === "string" ? { targetId: options.targetId } : {}),
      ...(typeof options.targetType === "string" ? { targetType: options.targetType } : {}),
      ...(options.includeExpired === true ? { includeExpired: true } : {}),
    });
    const scoped = records.filter((record) => !record.sessionId || sessionId === null || record.sessionId === sessionId);
    return { owner, sessionId, records: scoped, count: scoped.length };
  }

  async function forgetOwn(owner, id, options = {}) {
    const resolvedOwner = requireOwner(owner);
    if (typeof id !== "string" || id.trim() === "") return null;
    const records = await core.listAffect({ owner: resolvedOwner, includeExpired: true });
    const record = records.find((item) => item.id === id);
    if (!record) return null;
    if (typeof options.sessionId === "string" && options.sessionId !== "" && record.sessionId && record.sessionId !== options.sessionId) return null;
    return core.forgetAffect(id, options.source ? { source: options.source } : undefined);
  }

  async function clearOwn(owner, options = {}) {
    const resolvedOwner = requireOwner(owner);
    const filters = { owner: resolvedOwner };
    if (typeof options.sessionId === "string") filters.sessionId = options.sessionId;
    if (typeof options.targetId === "string") filters.targetId = options.targetId;
    if (typeof options.targetType === "string") filters.targetType = options.targetType;
    if (options.expiredOnly === true) filters.expiredOnly = true;
    if (typeof options.source === "string") filters.source = options.source;
    return core.clearAffect(filters);
  }

  async function pruneExpired() {
    return core.clearAffect({ expiredOnly: true });
  }

  async function summary() {
    return core.getAffectSummary();
  }

  return Object.freeze({ mark, list, getContext, forgetOwn, clearOwn, pruneExpired, summary });
}
