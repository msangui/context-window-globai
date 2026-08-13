-- ===========================================================================
-- Context Window (TEXT pipeline v0.1) — relational + vector schema
-- ADR-005 (Data Management). Neon Postgres + pgvector.
--
-- Tables:
--   episodes                     — one row per date (idempotency via UNIQUE)
--   headlines                    — selected stories for an episode
--   llm_call_log                 — one row per model call (cost accounting)
--   semantic_dedup_embeddings    — 1536-d dedup memory (owned by BC-02)
-- ===========================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- --- Episodes --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS episodes (
    id            SERIAL PRIMARY KEY,
    date          DATE NOT NULL UNIQUE,               -- FR-10 same-day idempotency
    status        TEXT NOT NULL CHECK (status IN ('READY', 'SAFE_MODE', 'FAILED')),
    mode          TEXT NOT NULL CHECK (mode IN ('normal', 'fallback')),
    title         TEXT,
    description   TEXT,
    word_count    INTEGER,
    story_count   INTEGER,
    script        TEXT,
    hallucinations JSONB NOT NULL DEFAULT '[]'::jsonb,
    run_log       JSONB NOT NULL DEFAULT '{}'::jsonb,
    cost_usd      NUMERIC(12, 6) NOT NULL DEFAULT 0,  -- KPI-04: non-null on every episode
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_episodes_date_desc ON episodes (date DESC);

-- --- Headlines -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS headlines (
    id           SERIAL PRIMARY KEY,
    episode_id   INTEGER NOT NULL REFERENCES episodes (id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    url          TEXT NOT NULL,
    source       TEXT NOT NULL,
    score        INTEGER NOT NULL,
    is_deep_dive BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_headlines_episode_id ON headlines (episode_id);

-- --- LLM call log (FR-11 cost accounting) ----------------------------------
CREATE TABLE IF NOT EXISTS llm_call_log (
    id                SERIAL PRIMARY KEY,
    episode_date      DATE NOT NULL,
    agent             TEXT NOT NULL,                   -- curator | writer | editor
    model             TEXT NOT NULL,
    prompt_tokens     INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd_row      NUMERIC(12, 6) NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_llm_call_log_episode_date ON llm_call_log (episode_date);

-- --- Semantic dedup memory (BC-02, best-effort) ----------------------------
CREATE TABLE IF NOT EXISTS semantic_dedup_embeddings (
    id           SERIAL PRIMARY KEY,
    headline_url TEXT UNIQUE NOT NULL,
    title        TEXT NOT NULL DEFAULT '',
    embedding    vector(1536) NOT NULL,               -- NFR-07: pinned 1536-d
    accepted_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- IVFFlat cosine index for the 21-day rolling dedup window.
CREATE INDEX IF NOT EXISTS idx_dedup_embedding_cosine
    ON semantic_dedup_embeddings
    USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100);

CREATE INDEX IF NOT EXISTS idx_dedup_accepted_at ON semantic_dedup_embeddings (accepted_at);
