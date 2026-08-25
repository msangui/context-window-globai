/**
 * Three-layer deduplication against the 21-day history (SVC-02-BE / FR-04):
 *   1. URL match           — exact URL duplicate
 *   2. Title overlap       — title word-set overlap >= 0.6
 *   3. Semantic similarity — cosine distance < 0.08 (1536-d embeddings)
 *
 * The pure matching functions below take the history explicitly so they are
 * fully unit-testable without a database. If the semantic layer's embedding is
 * unavailable (null), layers 1 and 2 still apply (RSK-04).
 */
import { config } from "@/lib/config";
import type { DedupRecord } from "@/lib/db/dedup-store";

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "of", "to", "in", "on", "for", "with",
  "is", "are", "as", "at", "by", "from", "how", "why", "what", "new",
]);

export function tokenizeTitle(title: string): Set<string> {
  const tokens = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
  return new Set(tokens);
}

/** Jaccard-style overlap: |A ∩ B| / |smaller set|. Returns 0 for empty sets. */
export function titleOverlap(a: string, b: string): number {
  const setA = tokenizeTitle(a);
  const setB = tokenizeTitle(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) if (setB.has(token)) intersection += 1;
  return intersection / Math.min(setA.size, setB.size);
}

/** Cosine distance = 1 - cosine similarity. Returns 1 for a zero vector. */
export function cosineDistance(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) return 1;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  if (normA === 0 || normB === 0) return 1;
  return 1 - dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export type DuplicateReason = "url" | "title" | "semantic" | null;

export interface DedupOptions {
  titleOverlapThreshold?: number;
  semanticDistanceThreshold?: number;
}

/**
 * Returns the reason a candidate is a duplicate of any history record, or null
 * if it is novel. `candidateEmbedding` may be null (semantic layer skipped).
 */
export function findDuplicateReason(
  candidate: { url: string; title: string },
  candidateEmbedding: number[] | null,
  history: readonly DedupRecord[],
  opts: DedupOptions = {},
): DuplicateReason {
  const titleThreshold = opts.titleOverlapThreshold ?? config.curation.titleOverlapThreshold;
  const semanticThreshold =
    opts.semanticDistanceThreshold ?? config.curation.semanticDistanceThreshold;

  for (const record of history) {
    if (record.url === candidate.url) return "url";
  }
  for (const record of history) {
    if (titleOverlap(candidate.title, record.title) >= titleThreshold) return "title";
  }
  if (candidateEmbedding) {
    for (const record of history) {
      if (!record.embedding) continue;
      if (cosineDistance(candidateEmbedding, record.embedding) < semanticThreshold) {
        return "semantic";
      }
    }
  }
  return null;
}
