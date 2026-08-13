/**
 * Pipeline orchestration (SVC-05-BE / BC-05).
 *
 *   ingest → enrich → curate → dedup → write → edit → gate → persist
 *
 * Determinism (NFR-01): the orchestration body (`runPipeline`) reads no wall
 * clock, uses no randomness, and performs no direct I/O. It receives
 * `episodeDate` and `nowMs` as arguments; every side effect is confined to a
 * step function below (the `step()` boundary). In production these steps map to
 * durable Vercel Workflow steps ("use step"); here they are plain async
 * functions so the pipeline is runnable and testable without the workflow
 * runtime. Same-day idempotency is enforced downstream by the UNIQUE(date)
 * upsert in persistence (FR-10).
 */
import { logger } from "@/lib/logger";
import { CostLedger } from "@/lib/ai/cost";
import { ingestStories } from "@/lib/ingestion/ingest";
import { enrichCoverage } from "@/lib/ingestion/coverage";
import { curateStories } from "@/lib/curation/curate";
import { produceEpisode } from "@/lib/script/gate";
import { persistEpisodeScript, persistFailure } from "@/lib/persistence/persist";
import type { EpisodeStatus } from "@/lib/types";

export interface PipelineSummary {
  episodeDate: string;
  status: EpisodeStatus;
  costUsd: number;
  episodeId: number | null;
  persisted: boolean;
}

/** Marks a durable step boundary. A no-op wrapper today; swappable for the
 *  Vercel Workflows `step()` primitive in production. */
async function step<T>(name: string, fn: () => Promise<T>): Promise<T> {
  return fn().catch((err) => {
    logger.error(`step '${name}' threw`, {
      reason: err instanceof Error ? err.message : String(err),
    });
    throw err;
  });
}

/**
 * Deterministic pipeline body. `nowMs` is the single wall-clock value, supplied
 * by the (non-deterministic) trigger boundary and threaded through every step.
 */
export async function runPipeline(episodeDate: string, nowMs: number): Promise<PipelineSummary> {
  const ledger = new CostLedger();
  logger.info(`pipeline: run starting`, { episodeDate });

  try {
    const { stories, failedSources } = await step("ingest", () => ingestStories(nowMs));
    const enriched = await step("enrich", () => enrichCoverage(stories));
    const { brief, degradations } = await step("curate", () =>
      curateStories(enriched, episodeDate, nowMs, ledger),
    );
    const episode = await step("write-edit-gate", () => produceEpisode(brief, ledger));

    // Merge upstream diagnostics into the episode's run log before persisting.
    episode.runLog.steps.unshift(
      `ingest: ${stories.length} story/ies from feeds; ${failedSources.length} source(s) failed`,
    );
    episode.runLog.degradations.push(...degradations);
    if (failedSources.length > 0) {
      episode.runLog.degradations.push(`feeds:${failedSources.length}-failed`);
    }

    const outcome = await step("persist", () => persistEpisodeScript(episode, ledger));

    logger.info(`pipeline: run complete`, {
      episodeDate,
      status: episode.status,
      costUsd: outcome.costUsd,
    });
    return {
      episodeDate,
      status: episode.status,
      costUsd: outcome.costUsd,
      episodeId: outcome.episodeId,
      persisted: outcome.persisted,
    };
  } catch (err) {
    // Unhandled error after retries → terminal FAILED state is persisted.
    logger.error(`pipeline: unhandled error; persisting FAILED`, {
      episodeDate,
      reason: err instanceof Error ? err.message : String(err),
    });
    const outcome = await persistFailure(episodeDate, err, ledger).catch(() => ({
      persisted: false,
      episodeId: null,
      costUsd: ledger.totalCostUsd(),
    }));
    return {
      episodeDate,
      status: "FAILED",
      costUsd: outcome.costUsd,
      episodeId: outcome.episodeId,
      persisted: outcome.persisted,
    };
  }
}

/**
 * Fire-and-forget entry point used by the trigger routes. Returns immediately;
 * the workflow runs asynchronously (DYN-01) so the trigger route can ack fast.
 */
export function startPipeline(episodeDate: string, nowMs: number): void {
  void runPipeline(episodeDate, nowMs).catch((err) => {
    logger.error(`pipeline: background run rejected`, {
      episodeDate,
      reason: err instanceof Error ? err.message : String(err),
    });
  });
}
