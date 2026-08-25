import { test, expect, describe } from "bun:test";
import {
  stripHtml,
  collapseWhitespace,
  truncate,
  normalizeSummary,
} from "@/lib/ingestion/normalize";

describe("BC-01 normalization (TC_EPIC01_05)", () => {
  test("strips HTML tags and decodes common entities", () => {
    expect(stripHtml("<p>Hello <b>world</b> &amp; friends</p>")).toBe(
      " Hello  world  & friends ",
    );
  });

  test("collapses runs of whitespace and trims", () => {
    expect(collapseWhitespace("  a\n\n  b\t c  ")).toBe("a b c");
  });

  test("truncates to at most max chars (hard cut)", () => {
    expect(truncate("abcdef", 3)).toBe("abc");
    expect(truncate("ab", 5)).toBe("ab");
  });

  test("normalizeSummary strips, collapses, and truncates to 500", () => {
    const raw = `<div>${"word ".repeat(200)}</div>`;
    const out = normalizeSummary(raw, 500);
    expect(out.length).toBeLessThanOrEqual(500);
    expect(out).not.toContain("<");
    expect(out).not.toContain("  ");
  });
});
