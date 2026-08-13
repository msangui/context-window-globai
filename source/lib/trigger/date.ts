/**
 * Episode-date computation (SVC-05-BE). The episode date is the run key that
 * makes the pipeline idempotent (FR-10). It is computed here, at the trigger
 * boundary (a place where a wall-clock read is permitted), and then passed as
 * an argument into the deterministic pipeline body (NFR-01).
 *
 * The date is formatted YYYY-MM-DD in the operator timezone (default UTC).
 */
import { config } from "@/lib/config";

/** Formats an instant as YYYY-MM-DD in the given IANA timezone. */
export function formatEpisodeDate(instant: Date, timeZone: string): string {
  try {
    // en-CA yields ISO-style YYYY-MM-DD; timeZone selects the operator's day.
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(instant);
  } catch {
    // Unknown timezone → fall back to UTC.
    return instant.toISOString().slice(0, 10);
  }
}

/** Validates a caller-supplied YYYY-MM-DD date string. */
export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms);
}

/** Today's episode date in the configured operator timezone. */
export function todaysEpisodeDate(now: Date = new Date()): string {
  return formatEpisodeDate(now, config.operatorTimezone);
}
