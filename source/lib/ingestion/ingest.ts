/**
 * Content ingestion (SVC-01-BE / FR-01).
 *
 * Fetches each configured RSS source independently, isolates per-source
 * failures (RSK-01 / NFR-03), and normalizes items:
 *   - keep only items with BOTH a title and a link
 *   - keep only items published within the last 48h (inclusive boundary)
 *   - keep at most the first 50 items per source
 *   - HTML-strip, whitespace-collapse, and truncate the summary to 500 chars
 *
 * `nowMs` is passed in (never read from the wall clock here) so ingestion is
 * deterministic given its inputs (NFR-01).
 */
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import { normalizeSummary } from "@/lib/ingestion/normalize";
import { getFeedSources, type FeedSource } from "@/lib/ingestion/feeds";
import type { EnrichedStory, RawStory } from "@/lib/types";

/** Minimal shape of an rss-parser item (only the fields we consume). */
export interface FeedItem {
  title?: string;
  link?: string;
  isoDate?: string;
  pubDate?: string;
  contentSnippet?: string;
  content?: string;
  summary?: string;
}

/** Abstraction over the feed fetch so tests can inject fixtures/failures. */
export type FeedFetcher = (source: FeedSource) => Promise<FeedItem[]>;

/** Default fetcher backed by rss-parser (dynamically imported; Node-only). */
export const rssFetcher: FeedFetcher = async (source) => {
  const Parser = (await import("rss-parser")).default;
  const parser = new Parser();
  const feed = await parser.parseURL(source.url);
  return (feed.items ?? []) as FeedItem[];
};

function itemPublishedMs(item: FeedItem): number | null {
  const raw = item.isoDate ?? item.pubDate;
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function itemSummaryRaw(item: FeedItem): string {
  return item.contentSnippet ?? item.summary ?? item.content ?? "";
}

/**
 * Filters + normalizes a single source's raw items into RawStory[]. Pure given
 * `nowMs`. Exported for unit testing (CLASS-08).
 */
export function normalizeSourceItems(
  items: readonly FeedItem[],
  source: FeedSource,
  nowMs: number,
): RawStory[] {
  const windowMs = config.ingest.windowHours * 60 * 60 * 1000;
  const cutoff = nowMs - windowMs;
  const out: RawStory[] = [];

  for (const item of items) {
    if (out.length >= config.ingest.maxItemsPerSource) break;

    const title = item.title?.trim();
    const link = item.link?.trim();
    if (!title || !link) continue;

    const publishedAtMs = itemPublishedMs(item);
    if (publishedAtMs === null) continue;
    // Inclusive 48h boundary (>= cutoff) and not in the future.
    if (publishedAtMs < cutoff || publishedAtMs > nowMs) continue;

    out.push({
      title,
      link,
      publishedAtMs,
      summary: normalizeSummary(itemSummaryRaw(item), config.ingest.summaryMaxChars),
      source: source.name,
      sourceTier: source.tier,
    });
  }

  return out;
}

export interface IngestResult {
  stories: EnrichedStory[];
  failedSources: string[];
}

/**
 * Ingests all sources. Each source is fetched independently; a failing source
 * is logged and skipped, and the run continues with the available sources
 * (returns an empty list if every source fails).
 */
export async function ingestStories(
  nowMs: number,
  fetcher: FeedFetcher = rssFetcher,
  sources: readonly FeedSource[] = getFeedSources(),
): Promise<IngestResult> {
  const results = await Promise.allSettled(
    sources.map(async (source) => ({
      source,
      items: await fetcher(source),
    })),
  );

  const stories: EnrichedStory[] = [];
  const failedSources: string[] = [];

  results.forEach((result, i) => {
    const source = sources[i]!;
    if (result.status === "rejected") {
      failedSources.push(source.name);
      logger.warn(`ingest: source failed, skipping`, {
        source: source.name,
        reason: result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
      return;
    }
    for (const raw of normalizeSourceItems(result.value.items, source, nowMs)) {
      // coverageCount defaults to 1; the enrich step (FR-02) may raise it.
      stories.push({ ...raw, coverageCount: 1 });
    }
  });

  return { stories, failedSources };
}
