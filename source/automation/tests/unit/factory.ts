/**
 * Deterministic test-data factories (not a spec file; helper module).
 */
import type { EnrichedStory, SelectedStory, SourceTier } from "@/lib/types";

export const FIXED_NOW_MS = Date.UTC(2026, 6, 30, 12, 0, 0); // 2026-07-30T12:00:00Z

export function hoursAgo(hours: number, nowMs = FIXED_NOW_MS): number {
  return nowMs - hours * 60 * 60 * 1000;
}

export function makeStory(overrides: Partial<EnrichedStory> = {}): EnrichedStory {
  return {
    title: "A New Frontier Model Ships",
    link: "https://example.com/story",
    publishedAtMs: hoursAgo(6),
    summary: "A lab shipped a new model with better benchmarks.",
    source: "OpenAI Blog",
    sourceTier: 0,
    coverageCount: 1,
    ...overrides,
  };
}

export function makeStories(count: number, tier: SourceTier = 1): EnrichedStory[] {
  return Array.from({ length: count }, (_, i) =>
    makeStory({
      title: `Story number ${i} about models and agents`,
      link: `https://example.com/story-${i}`,
      source: `Source ${i}`,
      sourceTier: tier,
      coverageCount: 3,
      publishedAtMs: hoursAgo(6),
    }),
  );
}

export function makeSelected(overrides: Partial<SelectedStory> = {}): SelectedStory {
  return {
    ...makeStory(),
    score: 9,
    isDeepDive: false,
    timeAllocationSeconds: 90,
    comedyAngle: null,
    ...overrides,
  };
}
