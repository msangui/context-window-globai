/**
 * Content curation step (SVC-02-BE). Wires the deterministic curation logic to
 * the dedup memory and the Curator agent, then produces the EditorialBrief.
 *
 * Degradation policy (NFR-03):
 *  - DB/dedup unavailable → skip the dedup layers, keep the selection.
 *  - Embedding unavailable → skip only the semantic layer (URL + title apply).
 *  - Curator agent unavailable → keep deterministic editorial defaults.
 * None of these fail the run.
 */
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import { curateDeterministic } from "@/lib/curation/filter";
import { findDuplicateReason } from "@/lib/curation/dedup";
import { enrichEditorial } from "@/lib/curation/curator";
import { embedText } from "@/lib/ai/gateway";
import type { CostLedger } from "@/lib/ai/cost";
import { isDbConfigured } from "@/lib/db/client";
import { getRecentDedupRecords, insertDedupRecords, type DedupRecord } from "@/lib/db/dedup-store";
import type { EditorialBrief, EnrichedStory, SelectedStory } from "@/lib/types";

export interface CurateResult {
  brief: EditorialBrief;
  degradations: string[];
}

export async function curateStories(
  stories: readonly EnrichedStory[],
  episodeDate: string,
  nowMs: number,
  ledger: CostLedger,
): Promise<CurateResult> {
  const degradations: string[] = [];

  // 1. Deterministic score → filter → order → select → deep-dive mark.
  const selected = curateDeterministic(stories, nowMs);

  // 2. Deduplicate against the 21-day history (best-effort).
  const { kept, acceptedEmbeddings } = await deduplicate(selected, ledger, degradations);

  // 3. Editorial enrichment (Curator agent; deterministic defaults on failure).
  const enrichment = await enrichEditorial(kept, ledger);
  if (enrichment.degraded) degradations.push("curator-enrichment");

  // 4. Persist accepted headline embeddings to the dedup memory (best-effort).
  await writeDedupMemory(enrichment.stories, acceptedEmbeddings, degradations);

  const deepDivePicks = enrichment.stories.filter((s) => s.isDeepDive);
  const brief: EditorialBrief = {
    episodeDate,
    selectedStories: enrichment.stories,
    deepDivePicks,
    coldOpenIdea: enrichment.coldOpenIdea,
  };
  return { brief, degradations };
}

interface DeduplicateResult {
  kept: SelectedStory[];
  acceptedEmbeddings: Map<string, number[]>;
}

async function deduplicate(
  selected: readonly SelectedStory[],
  ledger: CostLedger,
  degradations: string[],
): Promise<DeduplicateResult> {
  const acceptedEmbeddings = new Map<string, number[]>();

  let history: DedupRecord[] = [];
  if (isDbConfigured()) {
    try {
      history = await getRecentDedupRecords();
    } catch (err) {
      degradations.push("dedup-history-read");
      logger.warn(`dedup: history read failed; skipping dedup layers`, {
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    degradations.push("dedup-no-db");
  }

  const kept: SelectedStory[] = [];
  for (const story of selected) {
    const embedding = await embedText(`${story.title}\n${story.summary}`, ledger);
    if (embedding) acceptedEmbeddings.set(story.link, embedding);
    else degradations.push("semantic-embedding");

    const reason = findDuplicateReason(
      { url: story.link, title: story.title },
      embedding,
      history,
    );
    if (reason) {
      logger.info(`dedup: dropped story`, { title: story.title, reason });
      continue;
    }
    kept.push(story);
  }

  // Re-mark deep dives over the surviving set so the count stays correct.
  let marked = 0;
  const remarked = kept.map((s) => {
    const isDeepDive = marked < config.curation.deepDiveCount && s.coverageCount >= 2;
    if (isDeepDive) marked += 1;
    return { ...s, isDeepDive };
  });

  return { kept: remarked, acceptedEmbeddings };
}

async function writeDedupMemory(
  stories: readonly SelectedStory[],
  embeddings: Map<string, number[]>,
  degradations: string[],
): Promise<void> {
  if (!isDbConfigured()) return;
  const records = stories
    .map((s) => {
      const embedding = embeddings.get(s.link);
      return embedding ? { url: s.link, title: s.title, embedding } : null;
    })
    .filter((r): r is { url: string; title: string; embedding: number[] } => r !== null);

  if (records.length === 0) return;
  try {
    await insertDedupRecords(records);
  } catch (err) {
    degradations.push("dedup-memory-write");
    logger.warn(`dedup: memory write failed`, {
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}
