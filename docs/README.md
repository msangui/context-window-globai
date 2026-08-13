# Specifications

This build implements **Context Window (TEXT pipeline v0.1)** — the product
defined by an agent-native specification set (PRD, ADRs, bounded contexts,
service specs, design system, and a QE test plan).

## How the implementation maps to the spec

| Spec area | Where it lives in the code |
|-----------|----------------------------|
| PRD FR-01 — News ingestion | `source/lib/ingestion/` (feeds, normalize, ingest) |
| PRD FR-02 — Cross-coverage enrichment | `source/lib/ingestion/coverage.ts` |
| PRD FR-03/03a — Deterministic curation + editorial brief | `source/lib/curation/` (scoring, filter, curator, curate) |
| PRD FR-04 — 3-layer deduplication | `source/lib/curation/dedup.ts` + `source/lib/db/dedup-store.ts` |
| PRD FR-05 — Two-host script writing | `source/lib/script/writer.ts`, `source/lib/prompts/` |
| PRD FR-06/07/08 — Edit, gate, rewrite | `source/lib/script/{editor,gate,validate}.ts` |
| PRD FR-09/10/11 — Persistence, idempotency, cost | `source/lib/persistence/`, `source/lib/db/`, `source/lib/ai/cost.ts` |
| PRD FR-12/13/14 — Triggers + inspection | `source/app/api/**`, `source/lib/trigger/`, `source/lib/workflow/` |
| Design system (status colors, tokens) | `source/app/globals.css` |
| ADR-001..012 | Tech stack realized across `source/` (see `source/README.md`) |

The complete multi-document specification bundle (ADRs, bounded contexts,
per-service specs, QE plan, audits) is the project's input artifact set and is
the authoritative source of truth for downstream work.
