import { test, expect, describe } from "bun:test";
import { normalizeSourceItems, ingestStories, type FeedItem } from "@/lib/ingestion/ingest";
import type { FeedSource } from "@/lib/ingestion/feeds";
import { FIXED_NOW_MS, hoursAgo } from "./factory";

const SOURCE: FeedSource = { name: "Test Feed", url: "https://feed.test/rss", tier: 0 };

function item(overrides: Partial<FeedItem>): FeedItem {
  return {
    title: "A story",
    link: "https://feed.test/a",
    isoDate: new Date(hoursAgo(6)).toISOString(),
    contentSnippet: "plain summary",
    ...overrides,
  };
}

describe("BC-01 ingestion filter + normalize (TC_EPIC01_02..05,10)", () => {
  test("retains only items with title AND link (TC_EPIC01_03)", () => {
    const items = [
      item({ title: undefined }),
      item({ link: undefined }),
      item({ title: "ok", link: "https://feed.test/ok" }),
    ];
    const out = normalizeSourceItems(items, SOURCE, FIXED_NOW_MS);
    expect(out).toHaveLength(1);
    expect(out[0]!.link).toBe("https://feed.test/ok");
  });

  test("keeps only items within the 48h window, inclusive boundary (TC_EPIC01_02/10)", () => {
    const items = [
      item({ link: "in", isoDate: new Date(hoursAgo(47)).toISOString() }),
      item({ link: "edge", isoDate: new Date(hoursAgo(48)).toISOString() }),
      item({ link: "out", isoDate: new Date(hoursAgo(49)).toISOString() }),
    ];
    const links = normalizeSourceItems(items, SOURCE, FIXED_NOW_MS).map((s) => s.link);
    expect(links).toContain("in");
    expect(links).toContain("edge");
    expect(links).not.toContain("out");
  });

  test("caps at 50 items per source (TC_EPIC01_04)", () => {
    const items = Array.from({ length: 60 }, (_, i) =>
      item({ link: `https://feed.test/${i}` }),
    );
    expect(normalizeSourceItems(items, SOURCE, FIXED_NOW_MS)).toHaveLength(50);
  });

  test("normalizes summary: strips HTML, collapses ws, truncates to 500 (TC_EPIC01_05)", () => {
    const raw = `<p>${"spam ".repeat(300)}</p>`;
    const out = normalizeSourceItems([item({ contentSnippet: raw })], SOURCE, FIXED_NOW_MS);
    expect(out[0]!.summary.length).toBeLessThanOrEqual(500);
    expect(out[0]!.summary).not.toContain("<");
  });
});

describe("BC-01 per-source isolation (TC_EPIC01_01,06,07)", () => {
  const sources: FeedSource[] = [
    { name: "S0", url: "u0", tier: 0 },
    { name: "S1", url: "u1", tier: 1 },
    { name: "S2", url: "u2", tier: 2 },
  ];

  test("each source is fetched independently and results merged (TC_EPIC01_01)", async () => {
    const fetched: string[] = [];
    const fetcher = async (s: FeedSource): Promise<FeedItem[]> => {
      fetched.push(s.name);
      return [item({ link: `https://feed.test/${s.name}` })];
    };
    const result = await ingestStories(FIXED_NOW_MS, fetcher, sources);
    expect(fetched.sort()).toEqual(["S0", "S1", "S2"]);
    expect(result.stories).toHaveLength(3);
    expect(result.failedSources).toHaveLength(0);
  });

  test("a single failing source is logged and skipped, run continues (TC_EPIC01_06)", async () => {
    const fetcher = async (s: FeedSource): Promise<FeedItem[]> => {
      if (s.name === "S1") throw new Error("network down");
      return [item({ link: `https://feed.test/${s.name}` })];
    };
    const result = await ingestStories(FIXED_NOW_MS, fetcher, sources);
    expect(result.stories).toHaveLength(2);
    expect(result.failedSources).toEqual(["S1"]);
  });

  test("all sources failing yields an empty result, no throw (TC_EPIC01_07)", async () => {
    const fetcher = async (): Promise<FeedItem[]> => {
      throw new Error("all down");
    };
    const result = await ingestStories(FIXED_NOW_MS, fetcher, sources);
    expect(result.stories).toHaveLength(0);
    expect(result.failedSources).toHaveLength(3);
  });
});
