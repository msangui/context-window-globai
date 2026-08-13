/**
 * Cost accounting (FR-11 / BC-04).
 *
 *   cost_usd = (sum(input_tokens) * input_rate
 *             + sum(output_tokens) * output_rate) / 1_000_000
 *
 * Rates are placeholder values pending re-baseline for claude-opus-4-8
 * (ASM-01) and are environment-overridable.
 */
import { config } from "@/lib/config";
import type { LlmCall } from "@/lib/types";

/** Per-row cost for a single model call. */
export function computeCallCostUsd(
  inputTokens: number,
  outputTokens: number,
  inputRate = config.cost.inputPerMillion,
  outputRate = config.cost.outputPerMillion,
): number {
  return (inputTokens * inputRate + outputTokens * outputRate) / 1_000_000;
}

/** Episode cost = sum over the date's log rows. */
export function computeEpisodeCostUsd(
  calls: readonly Pick<LlmCall, "promptTokens" | "completionTokens">[],
  inputRate = config.cost.inputPerMillion,
  outputRate = config.cost.outputPerMillion,
): number {
  const totalInput = calls.reduce((acc, c) => acc + c.promptTokens, 0);
  const totalOutput = calls.reduce((acc, c) => acc + c.completionTokens, 0);
  return computeCallCostUsd(totalInput, totalOutput, inputRate, outputRate);
}

/**
 * Accumulates every LLM call made during one pipeline run so BC-04 can persist
 * exactly one log row per model call (KPI-03) and compute cost_usd (KPI-04).
 */
export class CostLedger {
  private readonly calls: LlmCall[] = [];

  record(call: Omit<LlmCall, "costUsdRow">): LlmCall {
    const costUsdRow = computeCallCostUsd(call.promptTokens, call.completionTokens);
    const full: LlmCall = { ...call, costUsdRow };
    this.calls.push(full);
    return full;
  }

  entries(): readonly LlmCall[] {
    return this.calls;
  }

  totalCostUsd(): number {
    return computeEpisodeCostUsd(this.calls);
  }
}
