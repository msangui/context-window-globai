/**
 * Central configuration. Every tunable is environment-overridable so behaviour
 * can be adjusted without a code change (curation thresholds, script bounds,
 * cost rates). Defaults match the PRD / SVC specs.
 *
 * NFR-01 note: this module reads process.env at call time via small helpers.
 * It performs no wall-clock reads or randomness, and is safe to import from the
 * (deterministic) orchestration body — all values are static configuration.
 */

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function str(name: string, fallback: string): string {
  const raw = process.env[name];
  return raw === undefined || raw.trim() === "" ? fallback : raw;
}

function bool(name: string): boolean {
  const raw = (process.env[name] ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

export const config = {
  // --- Ingestion (BC-01) ---
  ingest: {
    windowHours: 48,
    maxItemsPerSource: 50,
    summaryMaxChars: 500,
    coverageCap: 10,
  },

  // --- Curation (BC-02) ---
  get curation() {
    return {
      minScore: num("MIN_SCORE", 3),
      maxStories: num("MAX_STORIES", 14),
      deepDiveCount: num("DEEP_DIVE_COUNT", 4),
      dedupWindowDays: num("DEDUP_WINDOW_DAYS", 21),
      titleOverlapThreshold: num("TITLE_OVERLAP_THRESHOLD", 0.6),
      semanticDistanceThreshold: num("SEMANTIC_DISTANCE_THRESHOLD", 0.08),
      embeddingDimension: 1536,
    };
  },

  // --- Script production (BC-03) ---
  get script() {
    return {
      minWords: num("SCRIPT_MIN_WORDS", 2000),
      maxWords: num("SCRIPT_MAX_WORDS", 5000),
      targetWords: num("SCRIPT_TARGET_WORDS", 3400),
      maxRewritePasses: num("MAX_REWRITE_PASSES", 1),
      maxWriteRetries: num("MAX_WRITE_RETRIES", 2),
    };
  },

  // --- Cost accounting (BC-04, ASM-01 placeholder rates) ---
  get cost() {
    return {
      inputPerMillion: num("INPUT_COST_PER_MILLION", 15.0),
      outputPerMillion: num("OUTPUT_COST_PER_MILLION", 75.0),
    };
  },

  // --- Models (Vercel AI Gateway slugs) ---
  get models() {
    return {
      writer: str("WRITER_MODEL", "anthropic/claude-opus-4-8"),
      editor: str("EDITOR_MODEL", "anthropic/claude-opus-4-8"),
      curator: str("CURATOR_MODEL", "anthropic/claude-opus-4-8"),
      embedding: str("EMBEDDING_MODEL", "openai/text-embedding-3-small"),
    };
  },

  // --- Platform / operability ---
  get operatorTimezone() {
    return str("OPERATOR_TIMEZONE", "UTC");
  },
  get mockAiGateway() {
    return bool("MOCK_AI_GATEWAY");
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get databaseUrl() {
    return str("DATABASE_URL", "");
  },
  get serperApiKey() {
    return str("SERPER_API_KEY", "");
  },
} as const;

export type Config = typeof config;
