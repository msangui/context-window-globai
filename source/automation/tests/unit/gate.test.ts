// The mock gateway must be active for deterministic, keyless script production.
process.env.MOCK_AI_GATEWAY = "1";

import { test, expect, describe, beforeAll } from "bun:test";
import { produceEpisode } from "@/lib/script/gate";
import { CostLedger } from "@/lib/ai/cost";
import { validateScript } from "@/lib/script/validate";
import type { EditorialBrief } from "@/lib/types";
import { makeSelected } from "./factory";

function makeBrief(storyCount: number): EditorialBrief {
  const selectedStories = Array.from({ length: storyCount }, (_, i) =>
    makeSelected({
      title: `Story ${i}: a model, an agent, and a benchmark walk into a lab`,
      link: `https://example.com/s-${i}`,
      summary: `Summary ${i}: a lab reported a result worth a skeptical second look.`,
      isDeepDive: i < 2,
      coverageCount: 3,
    }),
  );
  return {
    episodeDate: "2026-07-30",
    selectedStories,
    deepDivePicks: selectedStories.filter((s) => s.isDeepDive),
    coldOpenIdea: "FLINT mispronounces a model name.",
  };
}

describe("BC-03 write→edit→gate (mock, TC_EPIC08_*)", () => {
  beforeAll(() => {
    process.env.MOCK_AI_GATEWAY = "1";
  });

  test("mock pipeline reaches READY with a valid, in-range script", async () => {
    const episode = await produceEpisode(makeBrief(6), new CostLedger());
    expect(episode.status).toBe("READY");
    expect(episode.mode).toBe("normal");
    expect(episode.script).not.toBeNull();
    expect(episode.wordCount).not.toBeNull();

    const validation = validateScript(episode.script!);
    expect(validation.valid).toBe(true);
    expect(validation.wordCount).toBeGreaterThanOrEqual(2000);
    expect(validation.wordCount).toBeLessThanOrEqual(5000);
  });

  test("cost is logged for every model call", async () => {
    const ledger = new CostLedger();
    await produceEpisode(makeBrief(4), ledger);
    // At least a writer call and an editor call were recorded.
    expect(ledger.entries().length).toBeGreaterThanOrEqual(2);
    expect(ledger.totalCostUsd()).toBeGreaterThan(0);
  });

  test("script production is deterministic for identical input", async () => {
    const a = await produceEpisode(makeBrief(5), new CostLedger());
    const b = await produceEpisode(makeBrief(5), new CostLedger());
    expect(a.script).toBe(b.script);
  });
});
