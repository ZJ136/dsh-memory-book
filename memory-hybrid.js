/**
 * Optional embedding hooks for Memory Book.
 *
 * No model or network is bundled: callers may pass an async embed(text)
 * function and a vectorWeight to core.recallHybrid(). Lexical retrieval is
 * always available; a missing or failing embedder falls back to it.
 */

export function normalizeVector(value) {
  if (!Array.isArray(value) || value.length === 0) return null;
  const result = new Array(value.length);
  for (let i = 0; i < value.length; i += 1) {
    const number = Number(value[i]);
    if (!Number.isFinite(number)) return null;
    result[i] = number;
  }
  return result;
}

export function cosineSimilarity(a, b) {
  const left = normalizeVector(a);
  const right = normalizeVector(b);
  if (!left || !right || left.length !== right.length) return 0;
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let i = 0; i < left.length; i += 1) {
    dot += left[i] * right[i];
    leftNorm += left[i] * left[i];
    rightNorm += right[i] * right[i];
  }
  if (leftNorm === 0 || rightNorm === 0) return 0;
  const value = dot / Math.sqrt(leftNorm * rightNorm);
  return Math.max(-1, Math.min(1, value));
}

export function normalizeLexicalScore(score) {
  if (!Number.isFinite(score) || score <= 0) return 0;
  return score / (score + 20);
}

export function combineHybridScore(lexicalScore, vectorScore, vectorWeight = 0.35) {
  const weight = Number.isFinite(vectorWeight) ? Math.max(0, Math.min(1, vectorWeight)) : 0.35;
  const lexical = normalizeLexicalScore(lexicalScore);
  const vector = Number.isFinite(vectorScore) ? Math.max(0, Math.min(1, vectorScore)) : 0;
  return (1 - weight) * lexical + weight * vector;
}
