/**
 * Editorial Reviewer (SVC-03-BE / FR-06 + FR-07). Calls the Editor agent to
 * line-edit and fact-check the draft against the source summaries, returning a
 * corrected script, the change list, hallucinations, and the `approved` verdict
 * that is the pipeline's only quality gate.
 */
import { config } from "@/lib/config";
import { generateObjectTyped } from "@/lib/ai/gateway";
import type { CostLedger } from "@/lib/ai/cost";
import { EditorOutputSchema } from "@/lib/schemas";
import { EDITOR_SYSTEM_PROMPT, editorUserMessage, toEditorReview } from "@/lib/prompts";
import type { EditorReview, EditorialBrief } from "@/lib/types";

export async function editScript(
  script: string,
  brief: EditorialBrief,
  ledger: CostLedger,
): Promise<EditorReview> {
  const output = await generateObjectTyped({
    agent: "editor",
    model: config.models.editor,
    system: EDITOR_SYSTEM_PROMPT,
    prompt: editorUserMessage(script, brief),
    schema: EditorOutputSchema,
    ledger,
    mockContext: { script },
  });
  return toEditorReview(output);
}
