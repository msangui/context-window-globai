/**
 * Deduplication memory (BC-02). Reads/writes the 1536-d headline embeddings
 * plus URL/title used by the three dedup layers. All queries are scoped to the
 * rolling window (DEDUP_WINDOW_DAYS). Best-effort: callers tolerate failures.
 */
import { query } from "@/lib/db/client";
import { config } from "@/lib/config";

export interface DedupRecord {
  url: string;
  title: string;
  embedding: number[] | null;
}

interface DedupRow {
  headline_url: string;
  title: string;
  embedding: string | null;
}

/** Parses a pgvector text representation ("[0.1,0.2,...]") into a number[]. */
function parseVector(raw: string | null): number[] | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^\[/, "").replace(/\]$/, "");
  if (trimmed === "") return null;
  const parts = trimmed.split(",").map((n) => Number(n));
  return parts.every((n) => Number.isFinite(n)) ? parts : null;
}

/** Formats a number[] into the pgvector text representation. */
function formatVector(vec: number[]): string {
  return `[${vec.join(",")}]`;
}

export async function getRecentDedupRecords(
  windowDays = config.curation.dedupWindowDays,
): Promise<DedupRecord[]> {
  const rows = await query<DedupRow>(
    `SELECT headline_url, title, embedding::text AS embedding
       FROM semantic_dedup_embeddings
      WHERE accepted_at >= now() - ($1 || ' days')::interval`,
    [windowDays],
  );
  return rows.map((r) => ({
    url: r.headline_url,
    title: r.title,
    embedding: parseVector(r.embedding),
  }));
}

export async function insertDedupRecords(
  records: readonly { url: string; title: string; embedding: number[] }[],
): Promise<void> {
  for (const rec of records) {
    await query(
      `INSERT INTO semantic_dedup_embeddings (headline_url, title, embedding)
       VALUES ($1, $2, $3::vector)
       ON CONFLICT (headline_url) DO NOTHING`,
      [rec.url, rec.title, formatVector(rec.embedding)],
    );
  }
}
