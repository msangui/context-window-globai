/**
 * Script Writer (SVC-03-BE / FR-05). Calls the Writer agent to produce the
 * two-host draft, validates it (word count, line prefixes, structure), and
 * retries on validation failure up to MAX_WRITE_RETRIES.
 */
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import { generateObjectTyped } from "@/lib/ai/gateway";
import type { CostLedger } from "@/lib/ai/cost";
import { ScriptOutputSchema, type ScriptOutput } from "@/lib/schemas";
import { WRITER_SYSTEM_PROMPT, writerUserMessage } from "@/lib/prompts";
import { validateScript, type ScriptValidation } from "@/lib/script/validate";
import type { EditorialBrief } from "@/lib/types";

export interface WriteResult {
  output: ScriptOutput;
  validation: ScriptValidation;
  attempts: number;
}

export async function writeScript(
  brief: EditorialBrief,
  ledger: CostLedger,
  feedback?: { changes: string[]; hallucinations: string[] },
): Promise<WriteResult> {
  const maxAttempts = 1 + config.script.maxWriteRetries;
  let last: { output: ScriptOutput; validation: ScriptValidation } | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const output = await generateObjectTyped({
      agent: "writer",
      model: config.models.writer,
      system: WRITER_SYSTEM_PROMPT,
      prompt: writerUserMessage(brief, feedback),
      schema: ScriptOutputSchema,
      ledger,
      mockContext: { brief, feedback },
    });

    const validation = validateScript(output.script);
    last = { output, validation };
    if (validation.valid) {
      return { output, validation, attempts: attempt };
    }
    logger.warn(`writer: script failed validation, retrying`, {
      attempt,
      errors: validation.errors,
    });
  }

  // Return the last (invalid) attempt; the gate decides how to handle it.
  return { output: last!.output, validation: last!.validation, attempts: maxAttempts };
}
