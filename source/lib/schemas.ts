/**
 * Zod schemas for every LLM output (NFR-02: 100% schema-constrained model
 * output; zero free-text JSON.parse of model responses). These schemas are
 * passed to the AI SDK `generateObject` call so the model output is validated
 * before it is ever used.
 */
import { z } from "zod";

/** Curator agent — per-story editorial enrichment + a cold-open idea. */
export const CurationOutputSchema = z.object({
  stories: z
    .array(
      z.object({
        /** Index into the input story list (stable ordering). */
        index: z.number().int().nonnegative(),
        time_allocation: z.union([
          z.literal(60),
          z.literal(90),
          z.literal(120),
        ]),
        comedy_angle: z.string().nullable(),
      }),
    )
    .default([]),
  cold_open_idea: z.string().nullable().default(null),
});
export type CurationOutput = z.infer<typeof CurationOutputSchema>;

/** Writer agent — the two-host draft script + episode metadata. */
export const ScriptOutputSchema = z.object({
  script: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  story_count: z.number().int().nonnegative(),
  deep_dive_picks: z.array(z.string()).default([]),
});
export type ScriptOutput = z.infer<typeof ScriptOutputSchema>;

/** Editor agent — corrected script, change list, hallucinations, verdict. */
export const EditorOutputSchema = z.object({
  corrected_script: z.string().min(1),
  changes: z.array(z.string()).default([]),
  hallucinations: z.array(z.string()).default([]),
  approved: z.boolean(),
});
export type EditorOutput = z.infer<typeof EditorOutputSchema>;
