/**
 * Minimal structured logger. Never logs secrets (CR-13). Used inside workflow
 * steps only — the deterministic orchestration body does no logging I/O.
 */
type Level = "info" | "warn" | "error";

function emit(level: Level, message: string, context?: Record<string, unknown>): void {
  const line = context
    ? `[${level}] ${message} ${safeJson(context)}`
    : `[${level}] ${message}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

function safeJson(context: Record<string, unknown>): string {
  try {
    return JSON.stringify(context);
  } catch {
    return "[uncloneable context]";
  }
}

export const logger = {
  info: (message: string, context?: Record<string, unknown>) => emit("info", message, context),
  warn: (message: string, context?: Record<string, unknown>) => emit("warn", message, context),
  error: (message: string, context?: Record<string, unknown>) => emit("error", message, context),
};
