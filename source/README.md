# Context Window — TEXT pipeline v0.1

A fully automated, deterministic pipeline that produces a **daily two-host
AI-news podcast script** — text only, with no human in the loop. Every weekday
it ingests AI news from tiered RSS feeds, curates and scores the most relevant
stories, writes a conversational two-host script, applies an LLM editorial gate
(with one automatic rewrite pass on failure), and persists exactly one episode
record per date.

```
ingest → enrich → curate → deduplicate → write → edit → gate → persist
```

This is the implementation of the product defined by the specification set
summarized in [`../docs/`](../docs) — see the [spec → code map](../docs/README.md).

---

## Hosts & output

- **FLINT** — main host: warm Texas drawl, enthusiastic generalist.
- **CLAIRE** — expert co-host: PhD ML researcher, clinical skeptic.

Script structure: `Cold Open → Story Rapidfire → Read These → Sign-off`.
Every non-empty line begins with `CLAIRE:`, `FLINT:`, or `# SECTION:`; the
script is validated to 2,000–5,000 words (target ~3,400).

Each run ends in exactly one terminal state:

| Status | Meaning |
|--------|---------|
| `READY` | Script approved; full script, metadata, and cost recorded |
| `SAFE_MODE` | Gate never passed after the rewrite; headlines-only fallback |
| `FAILED` | Unhandled error; error recorded in `run_log` |

---

## Tech stack (ADR-001)

| Layer | Technology |
|-------|-----------|
| Runtime | TypeScript (strict) on Next.js 15 App Router |
| Orchestration | Deterministic pipeline body → durable steps (Vercel Workflows in prod) |
| LLMs | `claude-opus-4-8` via Vercel AI Gateway (AI SDK `generateObject`, Zod-constrained) |
| Embeddings | `text-embedding-3-small` (1536-d) |
| Database | Neon Postgres + pgvector |
| Scheduling | Vercel Cron (weekdays, UTC) |
| Feeds | `rss-parser`; Serper (optional) for cross-coverage |

**Determinism (NFR-01):** the orchestration body reads no wall clock, uses no
randomness, and does no direct I/O — `episodeDate` and `nowMs` are passed in and
threaded through the steps; every side effect is confined to a step.

**Schema safety (NFR-02):** every LLM response is validated through a Zod schema
before use — zero free-text `JSON.parse` of model output.

**Graceful degradation (NFR-03):** optional stages (Serper coverage, semantic
dedup, Curator enrichment) degrade to defined defaults; no single step failure
fails the whole run.

---

## HTTP surface

| Route | Method | Auth | Notes |
|-------|--------|------|-------|
| `/` | GET | — | Static status page |
| `/api/episode/latest` | GET | — | Read-only latest episode as JSON; `404 {"error":"No episodes found"}` when none |
| `/api/trigger/scheduled` | POST / GET | `Bearer CRON_SECRET` | Cron trigger; `401 Unauthorized` on bad token |
| `/api/trigger/manual` | POST | `Bearer TRIGGER_SECRET` | Dev/testing trigger; `403` in production (guard checked first) |

The trigger routes are **fire-and-forget** (`void runPipeline(...)`): they ack
immediately and the pipeline runs asynchronously, so poll `GET
/api/episode/latest` for a terminal status.

---

## Local development

```bash
bun install

# 1) Start Postgres + pgvector (local-production parity)
docker compose up -d
export DATABASE_URL="postgres://postgres:postgres@localhost:5432/context_window"
bun run db:migrate          # applies db/schema.sql (idempotent)

# 2) Run the app (no LLM keys needed thanks to the mock gateway)
cp .env.example .env        # MOCK_AI_GATEWAY=1 is set by default
bun run dev

# 3) Trigger a run and inspect the result
curl -X POST -H "Authorization: Bearer $TRIGGER_SECRET" \
  -H 'Content-Type: application/json' -d '{}' \
  http://localhost:3000/api/trigger/manual
curl http://localhost:3000/api/episode/latest
```

### Mock gateway

With `MOCK_AI_GATEWAY=1`, all model calls are served by a **deterministic local
stub** (`lib/ai/mock.ts`) — no network, no keys. The pipeline runs end-to-end
and reaches `READY`, which is how the unit tests and the happy-path smoke test
run without credentials. Set `MOCK_AI_GATEWAY=0` and provide
`AI_GATEWAY_API_KEY` to use real models.

---

## Tests

```bash
bun test automation/tests/unit/   # 44 deterministic unit tests
bun run typecheck                 # tsc --noEmit (strict)
bun run build                     # next build
```

The unit suite covers the deterministic core: ingestion filter/normalize,
scoring formula, filter/order/select, deep-dive marking, the 3-layer dedup,
cost accounting, script validation, the write→edit→gate state machine (mock),
and trigger auth + date computation.

---

## Configuration

All tunables are environment-overridable — see [`.env.example`](.env.example).
Key ones: `MIN_SCORE` (3), `MAX_STORIES` (14), `DEEP_DIVE_COUNT` (4),
`DEDUP_WINDOW_DAYS` (21), `SCRIPT_MIN_WORDS`/`SCRIPT_MAX_WORDS` (2000/5000),
`MAX_REWRITE_PASSES` (1), and the placeholder cost rates
`INPUT_COST_PER_MILLION` / `OUTPUT_COST_PER_MILLION` (re-baseline before
production — PRD ASM-01).

---

## Source layout

```
source/
  app/                       Next.js App Router (page + 3 API routes)
  lib/
    ingestion/               feeds, normalize, ingest, coverage   (BC-01)
    curation/                scoring, filter, dedup, curator, curate (BC-02)
    script/                  validate, writer, editor, gate       (BC-03)
    persistence/             persist                              (BC-04)
    workflow/                pipeline orchestrator                (BC-05)
    trigger/                 auth, date
    ai/                      gateway, cost, mock
    db/                      client, episodes, dedup-store
    prompts/                 byte-stable system prompts (NFR-08)
    config.ts  schemas.ts  types.ts  logger.ts
  db/schema.sql              relational + pgvector DDL
  automation/tests/unit/     bun test suite
  docker-compose.yml  vercel.json  scripts/migrate.ts
```
