// src/lib/utils/string-similarity.ts

// Normalise strings for comparison
export function normaliseString(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics
    .replace(/[^a-z0-9\s]/g, ' ') // remove punctuation
    .replace(/\s+/g, ' ') // collapse spaces
    .trim();
}

// Levenshtein distance
export function levenshtein(a: string, b: string): number {
  const s = normaliseString(a);
  const t = normaliseString(b);

  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  const v0 = new Array(t.length + 1).fill(0);
  const v1 = new Array(t.length + 1).fill(0);

  for (let i = 0; i < v0.length; i++) v0[i] = i;

  for (let i = 0; i < s.length; i++) {
    v1[0] = i + 1;

    for (let j = 0; j < t.length; j++) {
      const cost = s[i] === t[j] ? 0 : 1;
      v1[j + 1] = Math.min(
        v1[j] + 1,
        v0[j + 1] + 1,
        v0[j] + cost
      );
    }

    for (let j = 0; j < v0.length; j++) v0[j] = v1[j];
  }

  return v1[t.length];
}

// Similarity in [0, 1]
export function levenshteinSimilarity(a: string, b: string): number {
  const s = normaliseString(a);
  const t = normaliseString(b);
  if (!s.length && !t.length) return 1;
  const dist = levenshtein(s, t);
  const maxLen = Math.max(s.length, t.length) || 1;
  return 1 - dist / maxLen;
}

// Simple keyword overlap (for category‑scoped similarity)
export function keywordOverlapScore(a: string, b: string): number {
  const sa = new Set(normaliseString(a).split(' ').filter(Boolean));
  const sb = new Set(normaliseString(b).split(' ').filter(Boolean));
  if (!sa.size || !sb.size) return 0;

  let overlap = 0;
  for (const word of sa) {
    if (sb.has(word)) overlap++;
  }
  return overlap / Math.max(sa.size, sb.size);
}