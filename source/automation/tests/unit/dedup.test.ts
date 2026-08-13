import { test, expect, describe } from "bun:test";
import {
  titleOverlap,
  cosineDistance,
  findDuplicateReason,
  tokenizeTitle,
} from "@/lib/curation/dedup";
import type { DedupRecord } from "@/lib/db/dedup-store";

describe("BC-02 dedup layers (TC_EPIC05_*)", () => {
  test("title overlap ignores stopwords and is symmetric-ish", () => {
    expect(tokenizeTitle("The New Frontier Model").has("the")).toBe(false);
    expect(titleOverlap("OpenAI ships a new frontier model", "A new frontier model from OpenAI")).toBeGreaterThan(
      0.6,
    );
    expect(titleOverlap("Cats sleep all day", "Quantum computing milestone")).toBeLessThan(0.6);
  });

  test("cosine distance is 0 for identical vectors and ~1 for orthogonal", () => {
    expect(cosineDistance([1, 0, 0], [1, 0, 0])).toBeCloseTo(0, 6);
    expect(cosineDistance([1, 0], [0, 1])).toBeCloseTo(1, 6);
  });

  const history: DedupRecord[] = [
    { url: "https://a.com/x", title: "OpenAI ships a new frontier model", embedding: [1, 0, 0] },
  ];

  test("URL layer catches exact URL duplicates", () => {
    const reason = findDuplicateReason(
      { url: "https://a.com/x", title: "totally different words here" },
      null,
      history,
    );
    expect(reason).toBe("url");
  });

  test("title layer catches high word-overlap duplicates", () => {
    const reason = findDuplicateReason(
      { url: "https://b.com/y", title: "New frontier model shipped by OpenAI" },
      null,
      history,
    );
    expect(reason).toBe("title");
  });

  test("semantic layer catches near-vectors under threshold", () => {
    const reason = findDuplicateReason(
      { url: "https://c.com/z", title: "unrelated headline text entirely" },
      [1, 0.0001, 0],
      history,
    );
    expect(reason).toBe("semantic");
  });

  test("novel story returns null; semantic skipped when embedding is null (RSK-04)", () => {
    const reason = findDuplicateReason(
      { url: "https://d.com/w", title: "unrelated headline text entirely" },
      null,
      history,
    );
    expect(reason).toBeNull();
  });
});
