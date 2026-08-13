/**
 * Editorial enrichment via the Curator agent (SVC-02-BE / FR-03a).
 *
 * Adds per-story time_allocation + comedy_angle and an episode cold-open idea.
 * On any failure the deterministic defaults are kept (time_allocation=90,
 * comedy_angle=null, cold_open_idea=null) and the run continues (NFR-03).
 */
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import { generateObjectTyped } from "@/lib/ai/gateway";
import type { CostLedger } from "@/lib/ai/cost";
import { CurationOutputSchema } from "@/lib/schemas";
import { CURATOR_SYSTEM_PROMPT, curatorUserMessage } from "@/lib/prompts";
import type { SelectedStory } from "@/lib/types";

export interface EnrichmentResult {
  stories: SelectedStory[];
  coldOpenIdea: string | null;
  degraded: boolean;
}

export async function enrichEditorial(
  stories: readonly SelectedStory[],
  ledger: CostLedger,
): Promise<EnrichmentResult> {
  if (stories.length === 0) {
    return { stories: [], coldOpenIdea: null, degraded: false };
  }

  try {
    const output = await generateObjectTyped({
      agent: "curator",
      model: config.models.curator,
      system: CURATOR_SYSTEM_PROMPT,
      prompt: curatorUserMessage(stories),
      schema: CurationOutputSchema,
      ledger,
      mockContext: { count: stories.length },
    });

    const byIndex = new Map(output.stories.map((s) => [s.index, s]));
    const enriched = stories.map((story, i) => {
      const patch = byIndex.get(i);
      if (!patch) return story;
      return {
        ...story,
        timeAllocationSeconds: patch.time_allocation,
        comedyAngle: patch.comedy_angle,
      };
    });

    return { stories: enriched, coldOpenIdea: output.cold_open_idea, degraded: false };
  } catch (err) {
    logger.warn(`curator enrichment failed; using deterministic defaults`, {
      reason: err instanceof Error ? err.message : String(err),
    });
    return { stories: [...stories], coldOpenIdea: null, degraded: true };
  }
}
