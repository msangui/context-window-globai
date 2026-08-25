/**
 * Cross-coverage enrichment (SVC-01-BE / FR-02).
 *
 * Enriches each story with `coverage_count = min(10, max(1, organic-result
 * count))` via the Serper search API. If Serper is unconfigured or a lookup
 * fails, coverage_count stays at its default of 1 and the run continues
 * (RSK-03 — no hard block).
 */
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import type { EnrichedStory } from "@/lib/types";

/** Abstraction over the search lookup so tests can inject results/failures. */
export type CoverageLookup = (title: string) => Promise<number | null>;

/** Default lookup backed by Serper's organic result count. */
export const serperLookup: CoverageLookup = async (title) => {
  const key = config.serperApiKey;
  if (!key) return null;
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ q: title, num: 10 }),
  });
  if (!res.ok) throw new Error(`serper responded ${res.status}`);
  const data = (await res.json()) as { organic?: unknown[] };
  return Array.isArray(data.organic) ? data.organic.length : 0;
};

function clampCoverage(count: number): number {
  return Math.min(config.ingest.coverageCap, Math.max(1, count));
}

/**
 * Returns a new list where each story's coverageCount reflects the search
 * signal. Serper is optional and best-effort; failures leave coverageCount=1.
 */
export async function enrichCoverage(
  stories: readonly EnrichedStory[],
  lookup: CoverageLookup = serperLookup,
): Promise<EnrichedStory[]> {
  if (!config.serperApiKey) {
    // Not configured: coverage_count defaults to 1 for all stories.
    return stories.map((s) => ({ ...s, coverageCount: 1 }));
  }

  return Promise.all(
    stories.map(async (story) => {
      try {
        const count = await lookup(story.title);
        if (count === null) return { ...story, coverageCount: 1 };
        return { ...story, coverageCount: clampCoverage(count) };
      } catch (err) {
        logger.warn(`coverage lookup failed; defaulting to 1`, {
          reason: err instanceof Error ? err.message : String(err),
        });
        return { ...story, coverageCount: 1 };
      }
    }),
  );
}
