/**
 * Domain types shared across the pipeline. These flow in-memory between the
 * bounded contexts within a single durable workflow run (ASM-BC-02).
 */

export type SourceTier = 0 | 1 | 2;

/** A raw, un-normalized item straight from an RSS feed. */
export interface RawStory {
  title: string;
  link: string;
  /** Epoch milliseconds of publication (deterministic; no Date parsing later). */
  publishedAtMs: number;
  summary: string;
  source: string;
  sourceTier: SourceTier;
}

/** A normalized story enriched with a cross-coverage signal (BC-01 output). */
export interface EnrichedStory {
  title: string;
  link: string;
  publishedAtMs: number;
  summary: string;
  source: string;
  sourceTier: SourceTier;
  /** Weak proxy for how many sources covered the story (>=1, capped at 10). */
  coverageCount: number;
}

/** A scored story (BC-02 intermediate). */
export interface ScoredStory extends EnrichedStory {
  score: number;
}

/** A selected story after filter + order + select + deep-dive marking. */
export interface SelectedStory extends ScoredStory {
  isDeepDive: boolean;
  /** Editorial enrichment (Curator agent); deterministic defaults on failure. */
  timeAllocationSeconds: 60 | 90 | 120;
  comedyAngle: string | null;
}

/** The editorial brief handed to Script Production (BC-02 → BC-03). */
export interface EditorialBrief {
  episodeDate: string; // YYYY-MM-DD
  selectedStories: SelectedStory[];
  deepDivePicks: SelectedStory[];
  coldOpenIdea: string | null;
}

export type EpisodeStatus = "READY" | "SAFE_MODE" | "FAILED";
export type EpisodeMode = "normal" | "fallback";

/** The result of the Editor agent (BC-03). */
export interface EditorReview {
  correctedScript: string;
  changes: string[];
  hallucinations: string[];
  approved: boolean;
}

/** The finished script object handed to Persistence (BC-03 → BC-04). */
export interface EpisodeScript {
  episodeDate: string;
  status: Extract<EpisodeStatus, "READY" | "SAFE_MODE">;
  mode: EpisodeMode;
  title: string | null;
  description: string | null;
  script: string | null;
  wordCount: number | null;
  storyCount: number;
  hallucinations: string[];
  selectedStories: SelectedStory[];
  runLog: RunLog;
}

/** Structured, operator-facing diagnostics persisted with every episode. */
export interface RunLog {
  steps: string[];
  editorialGateSummary?: string;
  rewriteAttempted?: boolean;
  degradations: string[];
  error?: string;
}

/** One logged LLM call (FR-11). */
export interface LlmCall {
  agent: "curator" | "writer" | "editor";
  model: string;
  promptTokens: number;
  completionTokens: number;
  costUsdRow: number;
}

/** The persisted episode as returned by the inspection surface (BC-04/FE). */
export interface EpisodeRecord {
  id: number;
  date: string;
  status: EpisodeStatus;
  mode: EpisodeMode;
  title: string | null;
  description: string | null;
  wordCount: number | null;
  storyCount: number | null;
  script: string | null;
  costUsd: string;
  createdAt: string;
  updatedAt: string;
}
