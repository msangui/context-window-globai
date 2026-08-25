# Context Window

**Context Window (TEXT pipeline v0.1)** is a fully automated, deterministic
pipeline that produces a daily two-host AI-news podcast script — text only, with
no human in the loop.

```
ingest → enrich → curate → deduplicate → write → edit → gate → persist
```

Every weekday it ingests AI news from tiered RSS feeds, curates and scores the
most relevant stories, writes a conversational two-host script (**FLINT** &
**CLAIRE**), applies an LLM editorial gate with one automatic rewrite pass on
failure, and persists exactly one episode record per date (`READY` /
`SAFE_MODE` / `FAILED`).

## Repository layout

| Path | Contents |
|------|----------|
| [`source/`](source) | The application — Next.js 15 + TypeScript. Build, run, and test instructions are in [`source/README.md`](source/README.md). |
| [`docs/`](docs) | Product-specification overview and a [spec → code map](docs/README.md). |

## Quick start

```bash
cd source
bun install
cp .env.example .env          # MOCK_AI_GATEWAY=1 → runs with no LLM keys
bun test automation/tests/unit/   # 44 tests
bun run dev                   # http://localhost:3000
```

See [`source/README.md`](source/README.md) for the full guide (database setup,
the mock gateway, the HTTP surface, and configuration).

## Tech stack

TypeScript (strict) · Next.js App Router · Vercel Workflows · Vercel AI Gateway
(`claude-opus-4-8`) · `text-embedding-3-small` (1536-d) · Neon Postgres +
pgvector · Vercel Cron · `rss-parser` · Zod.
