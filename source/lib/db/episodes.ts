/**
 * Episode persistence (BC-04). Owns the relational store: episodes, headlines,
 * and the LLM call log. Guarantees exactly one episode row per date via an
 * UPSERT on the UNIQUE(date) constraint (FR-09, FR-10).
 */
import { withTransaction, query } from "@/lib/db/client";
import type {
  EpisodeMode,
  EpisodeRecord,
  EpisodeStatus,
  LlmCall,
  RunLog,
  SelectedStory,
} from "@/lib/types";

export interface PersistEpisodeInput {
  date: string; // YYYY-MM-DD
  status: EpisodeStatus;
  mode: EpisodeMode;
  title: string | null;
  description: string | null;
  wordCount: number | null;
  storyCount: number | null;
  script: string | null;
  hallucinations: string[];
  runLog: RunLog;
  costUsd: number;
  headlines: readonly SelectedStory[];
  llmCalls: readonly LlmCall[];
}

interface EpisodeIdRow {
  id: number;
}

interface EpisodeRow {
  id: number;
  date: Date | string;
  status: EpisodeStatus;
  mode: EpisodeMode;
  title: string | null;
  description: string | null;
  word_count: number | null;
  story_count: number | null;
  script: string | null;
  cost_usd: string;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/**
 * Upserts the episode and (re)writes its headlines and LLM log rows atomically.
 * Returns the persisted episode id.
 */
export async function persistEpisode(input: PersistEpisodeInput): Promise<number> {
  return withTransaction(async (run) => {
    const rows = await run<EpisodeIdRow>(
      `INSERT INTO episodes
         (date, status, mode, title, description, word_count, story_count,
          script, hallucinations, run_log, cost_usd, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11, now())
       ON CONFLICT (date) DO UPDATE SET
         status = EXCLUDED.status,
         mode = EXCLUDED.mode,
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         word_count = EXCLUDED.word_count,
         story_count = EXCLUDED.story_count,
         script = EXCLUDED.script,
         hallucinations = EXCLUDED.hallucinations,
         run_log = EXCLUDED.run_log,
         cost_usd = EXCLUDED.cost_usd,
         updated_at = now()
       RETURNING id`,
      [
        input.date,
        input.status,
        input.mode,
        input.title,
        input.description,
        input.wordCount,
        input.storyCount,
        input.script,
        JSON.stringify(input.hallucinations),
        JSON.stringify(input.runLog),
        input.costUsd,
      ],
    );
    const episodeId = rows[0]!.id;

    // Idempotent re-run: replace child rows for this episode/date.
    await run(`DELETE FROM headlines WHERE episode_id = $1`, [episodeId]);
    for (const h of input.headlines) {
      await run(
        `INSERT INTO headlines (episode_id, title, url, source, score, is_deep_dive)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [episodeId, h.title, h.link, h.source, h.score, h.isDeepDive],
      );
    }

    await run(`DELETE FROM llm_call_log WHERE episode_date = $1`, [input.date]);
    for (const c of input.llmCalls) {
      await run(
        `INSERT INTO llm_call_log
           (episode_date, agent, model, prompt_tokens, completion_tokens, cost_usd_row)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [input.date, c.agent, c.model, c.promptTokens, c.completionTokens, c.costUsdRow],
      );
    }

    return episodeId;
  });
}

/** Read-only latest-episode query for the inspection surface (SVC-05-FE). */
export async function getLatestEpisode(): Promise<EpisodeRecord | null> {
  const rows = await query<EpisodeRow>(
    `SELECT id, date, status, mode, title, description, word_count, story_count,
            script, cost_usd, created_at, updated_at
       FROM episodes
      ORDER BY date DESC
      LIMIT 1`,
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    date: toIso(row.date),
    status: row.status,
    mode: row.mode,
    title: row.title,
    description: row.description,
    wordCount: row.word_count,
    storyCount: row.story_count,
    script: row.script,
    costUsd: row.cost_usd,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
