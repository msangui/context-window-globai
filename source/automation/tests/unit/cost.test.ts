import { test, expect, describe } from "bun:test";
import { computeCallCostUsd, computeEpisodeCostUsd, CostLedger } from "@/lib/ai/cost";

describe("BC-04 cost accounting (TC_EPIC11_*)", () => {
  test("cost_usd = (in*inRate + out*outRate) / 1e6", () => {
    // 1,000,000 input @ 15 + 1,000,000 output @ 75 = 90
    expect(computeCallCostUsd(1_000_000, 1_000_000, 15, 75)).toBeCloseTo(90, 6);
    expect(computeCallCostUsd(0, 0, 15, 75)).toBe(0);
  });

  test("episode cost sums over all log rows", () => {
    const calls = [
      { promptTokens: 500_000, completionTokens: 200_000 },
      { promptTokens: 500_000, completionTokens: 800_000 },
    ];
    // input 1,000,000 @15 = 15 ; output 1,000,000 @75 = 75 ; total 90
    expect(computeEpisodeCostUsd(calls, 15, 75)).toBeCloseTo(90, 6);
  });

  test("ledger records one row per call and is non-null (KPI-03/04)", () => {
    const ledger = new CostLedger();
    ledger.record({ agent: "writer", model: "m", promptTokens: 1000, completionTokens: 500 });
    ledger.record({ agent: "editor", model: "m", promptTokens: 2000, completionTokens: 100 });
    expect(ledger.entries()).toHaveLength(2);
    expect(ledger.totalCostUsd()).toBeGreaterThan(0);
    expect(ledger.entries()[0]!.costUsdRow).toBeGreaterThan(0);
  });
});
