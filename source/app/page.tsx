/**
 * Home page (SVC-05-FE). Static, server-rendered, read-only. No interactive
 * elements and no client-side storage (NFR-05) — Context Window v0.1 is an
 * API-first backend; this page documents the surface and confirms the runtime
 * is live (TC_EPIC15_02 asserts `<h1>Context Window</h1>` on GET /).
 */
export default function Home() {
  return (
    <main>
      <h1>Context Window</h1>
      <p className="tagline">
        A fully automated, deterministic pipeline that produces a daily two-host
        AI-news podcast script — text only, no human in the loop. TEXT pipeline
        v0.1.
      </p>

      <section>
        <h2>Pipeline</h2>
        <p className="pipeline">
          ingest → enrich → curate → deduplicate → write → edit → gate → persist
        </p>
      </section>

      <section>
        <h2>API surface</h2>
        <ul className="routes">
          <li>
            <code>GET /api/episode/latest</code>
            <span> — read-only inspection of the most recent episode (JSON)</span>
          </li>
          <li>
            <code>POST /api/trigger/scheduled</code>
            <span> — cron trigger (bearer <code>CRON_SECRET</code>)</span>
          </li>
          <li>
            <code>POST /api/trigger/manual</code>
            <span> — guarded dev/testing trigger (bearer <code>TRIGGER_SECRET</code>, non-production only)</span>
          </li>
        </ul>
      </section>

      <footer>
        <span className="status-badge status-badge-ready">v0.1</span>
        <span className="muted">
          Cost figures use placeholder rates pending re-baseline (PRD ASM-01).
        </span>
      </footer>
    </main>
  );
}
