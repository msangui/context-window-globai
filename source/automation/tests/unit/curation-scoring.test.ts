import { test, expect, describe } from "bun:test";
import { scoreStory, recencyPoints, tierPoints, coveragePoints } from "@/lib/curation/scoring";
import {
  filterByMinScore,
  orderStories,
  selectStories,
  markDeepDives,
  curateDeterministic,
} from "@/lib/curation/filter";
import { scoreStories } from "@/lib/curation/scoring";
import { makeStory, makeStories, FIXED_NOW_MS, hoursAgo } from "./factory";

describe("BC-02 scoring formula (TC_EPIC03_01)", () => {
  test("recency buckets: <=12h=+3, <=24h=+2, <=36h=+1, else 0", () => {
    expect(recencyPoints(hoursAgo(6), FIXED_NOW_MS)).toBe(3);
    expect(recencyPoints(hoursAgo(20), FIXED_NOW_MS)).toBe(2);
    expect(recencyPoints(hoursAgo(30), FIXED_NOW_MS)).toBe(1);
    expect(recencyPoints(hoursAgo(48), FIXED_NOW_MS)).toBe(0);
  });

  test("tier points: t0=+3, t1=+1, t2=0", () => {
    expect(tierPoints(0)).toBe(3);
    expect(tierPoints(1)).toBe(1);
    expect(tierPoints(2)).toBe(0);
  });

  test("coverage points: >=3=+3, >=2=+1, else 0", () => {
    expect(coveragePoints(3)).toBe(3);
    expect(coveragePoints(2)).toBe(1);
    expect(coveragePoints(1)).toBe(0);
  });

  test("total score is the sum of the three signals", () => {
    const story = makeStory({ publishedAtMs: hoursAgo(6), sourceTier: 0, coverageCount: 3 });
    expect(scoreStory(story, FIXED_NOW_MS)).toBe(9);
    const weak = makeStory({ publishedAtMs: hoursAgo(30), sourceTier: 2, coverageCount: 1 });
    expect(scoreStory(weak, FIXED_NOW_MS)).toBe(1);
  });
});

describe("BC-02 filter / order / select (TC_EPIC03_02..06)", () => {
  test("drops stories below MIN_SCORE (default 3)", () => {
    const scored = scoreStories(
      [
        makeStory({ link: "a", publishedAtMs: hoursAgo(6), sourceTier: 0, coverageCount: 3 }), // 9
        makeStory({ link: "b", publishedAtMs: hoursAgo(48), sourceTier: 2, coverageCount: 1 }), // 0
      ],
      FIXED_NOW_MS,
    );
    const kept = filterByMinScore(scored);
    expect(kept).toHaveLength(1);
    expect(kept[0]!.link).toBe("a");
  });

  test("tier-0 stories are ordered before tier-1/2", () => {
    const scored = scoreStories(
      [
        makeStory({ link: "t1", sourceTier: 1, coverageCount: 3, publishedAtMs: hoursAgo(6) }),
        makeStory({ link: "t0", sourceTier: 0, coverageCount: 1, publishedAtMs: hoursAgo(30) }),
      ],
      FIXED_NOW_MS,
    );
    const ordered = orderStories(scored);
    expect(ordered[0]!.link).toBe("t0");
  });

  test("selects at most MAX_STORIES (14), no padding when fewer pass", () => {
    const scored = scoreStories(makeStories(20, 1), FIXED_NOW_MS);
    expect(selectStories(scored)).toHaveLength(14);
    expect(selectStories(scored.slice(0, 8))).toHaveLength(8);
  });
});

describe("BC-02 deep-dive marking (TC_EPIC03_07..08)", () => {
  test("marks the top 4 with coverage>=2 as deep dives", () => {
    const scored = scoreStories(makeStories(10, 1), FIXED_NOW_MS); // all coverage 3
    const marked = markDeepDives(scored);
    expect(marked.filter((s) => s.isDeepDive)).toHaveLength(4);
  });

  test("coverage<2 is never a deep dive", () => {
    const scored = scoreStories(
      [makeStory({ coverageCount: 1, sourceTier: 0, publishedAtMs: hoursAgo(6) })],
      FIXED_NOW_MS,
    );
    expect(markDeepDives(scored)[0]!.isDeepDive).toBe(false);
  });
});

describe("BC-02 determinism (TC_EPIC03_09..11)", () => {
  test("same input produces byte-identical output", () => {
    const stories = makeStories(20, 1);
    const a = curateDeterministic(stories, FIXED_NOW_MS);
    const b = curateDeterministic(stories, FIXED_NOW_MS);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  test("empty selection when none meet MIN_SCORE (no throw)", () => {
    const weak = makeStories(5, 2).map((s) => ({ ...s, coverageCount: 1, publishedAtMs: hoursAgo(48) }));
    expect(curateDeterministic(weak, FIXED_NOW_MS)).toHaveLength(0);
  });
});
