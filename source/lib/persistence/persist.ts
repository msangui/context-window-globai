/**
 * Episode persistence step (SVC-04-BE). Computes cost_usd from the run's LLM
 * ledger, then upserts exactly one episode row per date with its headlines and
 * LLM log rows. Also handles the terminal FAILED path.
 */
import { logger } from "@/lib/logger";
import { config } from "@/lib/config";
import type { CostLedger } from "@/lib/ai/cost";
import { isDbConfigured } from "@/lib/db/client";
import { persistEpisode, type PersistEpisodeInput } from "@/lib/db/episodes";
import type { EpisodeScript, RunLog } from "@/lib/types";

export interface PersistOutcome {
  persisted: boolean;
  episodeId: number | null;
  costUsd: number;
}

/** Persists a READY or SAFE_MODE episode with full cost accounting. */
export async function persistEpisodeScript(
  episode: EpisodeScript,
  ledger: CostLedger,
): Promise<PersistOutcome> {
  const costUsd = ledger.totalCostUsd();

  const input: PersistEpisodeInput = {
    date: episode.episodeDate,
    status: episode.status,
    mode: episode.mode,
    title: episode.title,
    description: episode.description,
    wordCount: episode.wordCount,
    storyCount: episode.storyCount,
    script: episode.script,
    hallucinations: episode.hallucinations,
    runLog: episode.runLog,
    costUsd,
    // Headlines are written even for SAFE_MODE (headlines-only fallback).
    headlines: episode.selectedStories,
    llmCalls: ledger.entries(),
  };

  if (!isDbConfigured()) {
    logger.warn(`persist: DATABASE_URL unset; skipping write (dry-run)`, {
      date: episode.episodeDate,
      status: episode.status,
      costUsd,
    });
    return { persisted: false, episodeId: null, costUsd };
  }

  const episodeId = await persistEpisode(input);
  logger.info(`persist: episode upserted`, {
    id: episodeId,
    date: episode.episodeDate,
    status: episode.status,
    costUsd,
  });
  return { persisted: true, episodeId, costUsd };
}

/** Persists a terminal FAILED episode with the error recorded in run_log. */
export async function persistFailure(
  episodeDate: string,
  error: unknown,
  ledger: CostLedger,
  partialRunLog?: Partial<RunLog>,
): Promise<PersistOutcome> {
  const message = error instanceof Error ? error.message : String(error);
  const runLog: RunLog = {
    steps: partialRunLog?.steps ?? [],
    degradations: partialRunLog?.degradations ?? [],
    error: message,
  };
  const costUsd = ledger.totalCostUsd();

  if (!isDbConfigured()) {
    logger.error(`persist: FAILED episode not written (DATABASE_URL unset)`, {
      date: episodeDate,
      error: message,
    });
    return { persisted: false, episodeId: null, costUsd };
  }

  const episodeId = await persistEpisode({
    date: episodeDate,
    status: "FAILED",
    mode: "normal",
    title: null,
    description: null,
    wordCount: null,
    storyCount: null,
    script: null,
    hallucinations: [],
    runLog,
    costUsd,
    headlines: [],
    llmCalls: ledger.entries(),
  });
  logger.error(`persist: FAILED episode recorded`, { id: episodeId, date: episodeDate, error: message });
  return { persisted: true, episodeId, costUsd };
}

export const persistenceRates = {
  inputPerMillion: () => config.cost.inputPerMillion,
  outputPerMillion: () => config.cost.outputPerMillion,
};
