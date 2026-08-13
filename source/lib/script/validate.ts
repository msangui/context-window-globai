/**
 * Pure script validation (SVC-03-BE). No I/O, deterministic.
 *
 *  - Word count within [SCRIPT_MIN_WORDS, SCRIPT_MAX_WORDS].
 *  - Every non-empty line begins with "CLAIRE:", "FLINT:", or "# SECTION:".
 *  - Required structure present, in order:
 *      Cold Open → Story Rapidfire → Read These → Sign-off.
 */
import { config } from "@/lib/config";

const LINE_PREFIXES = ["CLAIRE:", "FLINT:", "# SECTION:"] as const;
const REQUIRED_SECTIONS = ["Cold Open", "Story Rapidfire", "Read These", "Sign-off"] as const;

/** Canonical word count: whitespace tokens, excluding bare "#" markers. */
export function countWords(script: string): number {
  return script
    .split(/\s+/)
    .filter((token) => token.length > 0 && token !== "#").length;
}

export function nonEmptyLines(script: string): string[] {
  return script
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

export function validateLinePrefixes(script: string): { valid: boolean; offending: string[] } {
  const offending = nonEmptyLines(script).filter(
    (line) => !LINE_PREFIXES.some((prefix) => line.startsWith(prefix)),
  );
  return { valid: offending.length === 0, offending };
}

export function validateStructure(script: string): { valid: boolean; missing: string[] } {
  const markers = nonEmptyLines(script)
    .filter((l) => l.startsWith("# SECTION:"))
    .map((l) => l.replace("# SECTION:", "").trim());

  const missing: string[] = [];
  let cursor = 0;
  for (const section of REQUIRED_SECTIONS) {
    const foundAt = markers.indexOf(section, cursor);
    if (foundAt === -1) {
      missing.push(section);
    } else {
      cursor = foundAt + 1;
    }
  }
  return { valid: missing.length === 0, missing };
}

export interface ScriptValidation {
  valid: boolean;
  wordCount: number;
  errors: string[];
}

export function validateScript(script: string): ScriptValidation {
  const errors: string[] = [];
  const wordCount = countWords(script);

  if (wordCount < config.script.minWords) {
    errors.push(`word count ${wordCount} below minimum ${config.script.minWords}`);
  }
  if (wordCount > config.script.maxWords) {
    errors.push(`word count ${wordCount} above maximum ${config.script.maxWords}`);
  }

  const prefixes = validateLinePrefixes(script);
  if (!prefixes.valid) {
    errors.push(`${prefixes.offending.length} line(s) missing a valid speaker/section prefix`);
  }

  const structure = validateStructure(script);
  if (!structure.valid) {
    errors.push(`missing/out-of-order section(s): ${structure.missing.join(", ")}`);
  }

  return { valid: errors.length === 0, wordCount, errors };
}
