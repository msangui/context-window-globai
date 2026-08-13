/**
 * Pure story-normalization helpers (BC-01). No I/O, no wall-clock, no
 * randomness — fully deterministic and unit-testable.
 */

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

/** Removes HTML tags and decodes a small set of common entities. */
export function stripHtml(input: string): string {
  const withoutTags = input.replace(/<[^>]*>/g, " ");
  return withoutTags.replace(/&[#a-zA-Z0-9]+;/g, (match) => HTML_ENTITIES[match] ?? " ");
}

/** Collapses all runs of whitespace to a single space and trims. */
export function collapseWhitespace(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

/** Truncates to at most `max` characters (no ellipsis; hard cut). */
export function truncate(input: string, max: number): string {
  return input.length <= max ? input : input.slice(0, max);
}

/** Full normalization: strip HTML → collapse whitespace → truncate. */
export function normalizeSummary(input: string, maxChars: number): string {
  return truncate(collapseWhitespace(stripHtml(input)), maxChars);
}
