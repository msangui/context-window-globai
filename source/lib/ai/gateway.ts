/**
 * LLM + embedding access via the Vercel AI Gateway (ADR-011).
 *
 * Design constraints honoured here:
 *  - NFR-02: every model response is validated through a Zod schema before use.
 *  - NFR-04: untrusted text is passed ONLY in the `prompt` (user) role; the
 *    caller's `system` prompt is a byte-stable static constant (NFR-08).
 *  - Graceful degradation (NFR-03): a failed call throws a typed error that
 *    callers convert into a deterministic default; embeddings are best-effort.
 *  - MOCK_AI_GATEWAY: when enabled, calls are served by a deterministic local
 *    stub so the pipeline runs end-to-end with no keys and no network.
 *
 * The `ai` SDK is imported dynamically so that mock runs, unit tests, and the
 * build do not hard-depend on network provider resolution. Its call surface is
 * accessed through narrow local types so a specific SDK minor version's strict
 * parameter typing does not leak into the pipeline.
 */
import type { z } from "zod";
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import { CostLedger } from "@/lib/ai/cost";
import { mockGenerateObject, mockEmbedding } from "@/lib/ai/mock";

export interface GenerateArgs<S extends z.ZodTypeAny> {
  agent: "curator" | "writer" | "editor";
  model: string;
  system: string;
  /** Untrusted content lives here and nowhere else (NFR-04). */
  prompt: string;
  schema: S;
  ledger: CostLedger;
  /** Deterministic seed material for mock mode (never sent to a real model). */
  mockContext?: unknown;
}

export class GatewayError extends Error {
  readonly agent: string;
  constructor(message: string, agent: string, cause?: unknown) {
    super(message);
    this.name = "GatewayError";
    this.agent = agent;
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

// --- Narrow local views of the AI SDK surface (version-tolerant) -----------
interface GenerateObjectResultLike {
  object: unknown;
  usage?: { inputTokens?: number; outputTokens?: number };
}
type GenerateObjectFn = (opts: Record<string, unknown>) => Promise<GenerateObjectResultLike>;

interface EmbedResultLike {
  embedding: number[];
  usage?: { tokens?: number };
}
type EmbedFn = (opts: Record<string, unknown>) => Promise<EmbedResultLike>;

/** Rough token estimate used for mock-mode cost logging (~4 chars/token). */
function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export async function generateObjectTyped<S extends z.ZodTypeAny>(
  args: GenerateArgs<S>,
): Promise<z.infer<S>> {
  const { agent, model, system, prompt, schema, ledger } = args;

  if (config.mockAiGateway) {
    const raw = mockGenerateObject(agent, args.mockContext);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      throw new GatewayError(`mock output failed schema validation`, agent, parsed.error);
    }
    ledger.record({
      agent,
      model,
      promptTokens: estimateTokens(system) + estimateTokens(prompt),
      completionTokens: estimateTokens(JSON.stringify(raw)),
    });
    return parsed.data;
  }

  try {
    const mod = (await import("ai")) as unknown as { generateObject: GenerateObjectFn };
    const result = await mod.generateObject({
      model,
      schema,
      system,
      prompt,
      // Prompt caching: byte-stable system prompt is cache-eligible (NFR-08).
      providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
    });

    ledger.record({
      agent,
      model,
      promptTokens: result.usage?.inputTokens ?? 0,
      completionTokens: result.usage?.outputTokens ?? 0,
    });

    // Re-validate defensively (the SDK already constrained to `schema`).
    const parsed = schema.safeParse(result.object);
    if (!parsed.success) {
      throw new GatewayError(`model output failed schema validation`, agent, parsed.error);
    }
    return parsed.data;
  } catch (err) {
    if (err instanceof GatewayError) throw err;
    logger.error(`gateway.generateObject failed`, { agent, model });
    throw new GatewayError(`generateObject failed for agent=${agent}`, agent, err);
  }
}

/**
 * Best-effort embedding (BC-02 semantic dedup). Returns a 1536-d vector, or
 * `null` if the embedding model is unavailable — callers then skip the semantic
 * dedup layer while URL + title-overlap layers still apply (RSK-04).
 */
export async function embedText(text: string, ledger?: CostLedger): Promise<number[] | null> {
  const dim = config.curation.embeddingDimension;

  if (config.mockAiGateway) {
    return mockEmbedding(text, dim);
  }

  try {
    const mod = (await import("ai")) as unknown as { embed: EmbedFn };
    const result = await mod.embed({ model: config.models.embedding, value: text });

    const vector = result.embedding;
    if (!Array.isArray(vector) || vector.length !== dim) {
      logger.warn(`embedding dimension mismatch; skipping semantic layer`, {
        got: Array.isArray(vector) ? vector.length : "n/a",
        expected: dim,
      });
      return null;
    }
    ledger?.record({
      agent: "curator",
      model: config.models.embedding,
      promptTokens: result.usage?.tokens ?? estimateTokens(text),
      completionTokens: 0,
    });
    return vector;
  } catch (err) {
    logger.warn(`embedding call failed; semantic dedup layer skipped`, {
      reason: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}
