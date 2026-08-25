/**
 * Deterministic story scoring (SVC-02-BE / FR-03).
 *
 *   Recency:  published <=12h ago = +3, <=24h = +2, <=36h = +1
 *   Tier:     Tier 0 = +3, Tier 1 = +1
 *   Coverage: >=3 sources = +3, >=2 sources = +1
 *
 * `nowMs` is an argument (never a wall-clock read) so scoring is deterministic
 * given its inputs (NFR-01, TC_EPIC03_09/10).
 */
import type { EnrichedStory, ScoredStory } from "@/lib/types";

const HOUR_MS = 60 * 60 * 1000;

export function recencyPoints(publishedAtMs: number, nowMs: number): number {
  const ageHours = (nowMs - publishedAtMs) / HOUR_MS;
  if (ageHours <= 12) return 3;
  if (ageHours <= 24) return 2;
  if (ageHours <= 36) return 1;
  return 0;
}

export function tierPoints(sourceTier: 0 | 1 | 2): number {
  if (sourceTier === 0) return 3;
  if (sourceTier === 1) return 1;
  return 0;
}

export function coveragePoints(coverageCount: number): number {
  if (coverageCount >= 3) return 3;
  if (coverageCount >= 2) return 1;
  return 0;
}

export function scoreStory(story: EnrichedStory, nowMs: number): number {
  return (
    recencyPoints(story.publishedAtMs, nowMs) +
    tierPoints(story.sourceTier) +
    coveragePoints(story.coverageCount)
  );
}

export function scoreStories(stories: readonly EnrichedStory[], nowMs: number): ScoredStory[] {
  return stories.map((story) => ({ ...story, score: scoreStory(story, nowMs) }));
}
