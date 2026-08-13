/**
 * Filtering, ordering, selection, and deep-dive marking (SVC-02-BE / FR-03).
 * All functions are pure and deterministic.
 */
import { config } from "@/lib/config";
import { scoreStories } from "@/lib/curation/scoring";
import type { EnrichedStory, ScoredStory, SelectedStory } from "@/lib/types";

/** Drops stories scoring below MIN_SCORE. */
export function filterByMinScore(
  stories: readonly ScoredStory[],
  minScore = config.curation.minScore,
): ScoredStory[] {
  return stories.filter((s) => s.score >= minScore);
}

/**
 * Orders stories: Tier-0 stories first, then everything else, each group sorted
 * by score descending. Uses a stable sort so equal keys preserve input order.
 */
export function orderStories(stories: readonly ScoredStory[]): ScoredStory[] {
  return [...stories].sort((a, b) => {
    const aTier0 = a.sourceTier === 0 ? 0 : 1;
    const bTier0 = b.sourceTier === 0 ? 0 : 1;
    if (aTier0 !== bTier0) return aTier0 - bTier0;
    return b.score - a.score;
  });
}

/** Selects at most MAX_STORIES (no padding when fewer pass the filter). */
export function selectStories(
  stories: readonly ScoredStory[],
  maxStories = config.curation.maxStories,
): ScoredStory[] {
  return stories.slice(0, maxStories);
}

/**
 * Marks the top `deepDiveCount` selected stories (in order) that have
 * coverageCount >= 2 as deep dives. Applies deterministic editorial defaults
 * (overwritten later by the Curator agent when available).
 */
export function markDeepDives(
  stories: readonly ScoredStory[],
  deepDiveCount = config.curation.deepDiveCount,
): SelectedStory[] {
  let marked = 0;
  return stories.map((s) => {
    const isDeepDive = marked < deepDiveCount && s.coverageCount >= 2;
    if (isDeepDive) marked += 1;
    return {
      ...s,
      isDeepDive,
      timeAllocationSeconds: 90,
      comedyAngle: null,
    };
  });
}

/**
 * Full deterministic curation: score → filter → order → select → mark.
 * Returns the selected stories with deep-dive flags and default editorial
 * fields. Semantic/URL/title dedup is applied separately (see dedup.ts).
 */
export function curateDeterministic(
  stories: readonly EnrichedStory[],
  nowMs: number,
  opts?: { minScore?: number; maxStories?: number; deepDiveCount?: number },
): SelectedStory[] {
  const scored = scoreStories(stories, nowMs);
  const filtered = filterByMinScore(scored, opts?.minScore);
  const ordered = orderStories(filtered);
  const selected = selectStories(ordered, opts?.maxStories);
  return markDeepDives(selected, opts?.deepDiveCount);
}
