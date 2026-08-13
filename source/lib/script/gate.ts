/**
 * Quality gate + automatic rewrite state machine (SVC-03-BE / FR-07 + FR-08).
 *
 *   write → edit → gate
 *     approved & valid          → READY
 *     not approved              → up to MAX_REWRITE_PASSES rewrite passes
 *       (feed changes + hallucinations back to the Writer, re-edit, re-gate)
 *     still not approved        → SAFE_MODE (fallback)
 *
 * The Editor's `approved` boolean is the ONLY quality gate. If the LLM is
 * entirely unavailable, the episode also degrades to SAFE_MODE rather than
 * failing the whole run (NFR-03). Verbatim sign-off preservation is enforced by
 * the Writer/Editor prompts; structural validity is re-checked here.
 */
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import type { CostLedger } from "@/lib/ai/cost";
import { writeScript } from "@/lib/script/writer";
import { editScript } from "@/lib/script/editor";
import { validateScript } from "@/lib/script/validate";
import type { EditorReview, EditorialBrief, EpisodeScript, RunLog } from "@/lib/types";

export async function produceEpisode(
  brief: EditorialBrief,
  ledger: CostLedger,
): Promise<EpisodeScript> {
  const runLog: RunLog = { steps: [], degradations: [], rewriteAttempted: false };
  const storyCount = brief.selectedStories.length;

  try {
    // --- Pass 0: initial write → edit → gate ---
    let draft = await writeScript(brief, ledger);
    runLog.steps.push(`writer: draft produced (${draft.validation.wordCount} words)`);
    let review = await editScript(draft.output.script, brief, ledger);
    runLog.steps.push(`editor: approved=${review.approved}, ${review.hallucinations.length} hallucination(s)`);

    let ready = gatePasses(review);

    // --- Rewrite passes on gate failure ---
    for (let pass = 1; pass <= config.script.maxRewritePasses && !ready; pass += 1) {
      runLog.rewriteAttempted = true;
      logger.info(`gate: not approved, executing rewrite pass ${pass}`);
      draft = await writeScript(brief, ledger, {
        changes: review.changes,
        hallucinations: review.hallucinations,
      });
      runLog.steps.push(`writer: rewrite pass ${pass} (${draft.validation.wordCount} words)`);
      review = await editScript(draft.output.script, brief, ledger);
      runLog.steps.push(`editor: rewrite approved=${review.approved}`);
      ready = gatePasses(review);
    }

    if (ready) {
      const validation = validateScript(review.correctedScript);
      runLog.editorialGateSummary = `Approved after ${runLog.rewriteAttempted ? "one rewrite pass" : "the first pass"}.`;
      return {
        episodeDate: brief.episodeDate,
        status: "READY",
        mode: "normal",
        title: draft.output.title,
        description: draft.output.description,
        script: review.correctedScript,
        wordCount: validation.wordCount,
        storyCount,
        hallucinations: review.hallucinations,
        selectedStories: brief.selectedStories,
        runLog,
      };
    }

    // --- Persistent gate failure → SAFE_MODE ---
    runLog.editorialGateSummary =
      "Editorial gate did not pass after the rewrite pass; finalized as SAFE_MODE (headlines only).";
    return safeMode(brief, storyCount, runLog);
  } catch (err) {
    // LLM entirely unavailable (or another script-production error): degrade.
    runLog.degradations.push("script-production");
    runLog.editorialGateSummary = `Script production unavailable (${
      err instanceof Error ? err.message : String(err)
    }); finalized as SAFE_MODE.`;
    logger.warn(`gate: script production failed; SAFE_MODE`, {
      reason: err instanceof Error ? err.message : String(err),
    });
    return safeMode(brief, storyCount, runLog);
  }
}

function gatePasses(review: EditorReview): boolean {
  return review.approved && validateScript(review.correctedScript).valid;
}

function safeMode(brief: EditorialBrief, storyCount: number, runLog: RunLog): EpisodeScript {
  return {
    episodeDate: brief.episodeDate,
    status: "SAFE_MODE",
    mode: "fallback",
    title: null,
    description: null,
    script: null,
    wordCount: null,
    storyCount,
    hallucinations: [],
    selectedStories: brief.selectedStories,
    runLog,
  };
}
