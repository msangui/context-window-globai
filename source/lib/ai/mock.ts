/**
 * Deterministic local model stub used when MOCK_AI_GATEWAY is enabled. No
 * network, no keys, no randomness — the same input always yields the same
 * output. This lets the full pipeline run end-to-end (and reach READY) in local
 * dev, CI, and the automation happy-path test without provider credentials.
 */
import { config } from "@/lib/config";
import { countWords } from "@/lib/script/validate";
import type { EditorialBrief, SelectedStory } from "@/lib/types";

interface WriterMockContext {
  brief: EditorialBrief;
  feedback?: { changes: string[]; hallucinations: string[] };
}
interface EditorMockContext {
  script: string;
}
interface CuratorMockContext {
  count: number;
}

export function mockGenerateObject(
  agent: "curator" | "writer" | "editor",
  context: unknown,
): unknown {
  switch (agent) {
    case "curator":
      return mockCuratorOutput(context as CuratorMockContext);
    case "writer":
      return mockWriterOutput(context as WriterMockContext);
    case "editor":
      return mockEditorOutput(context as EditorMockContext);
  }
}

function mockCuratorOutput(ctx: CuratorMockContext) {
  const count = Math.max(0, ctx?.count ?? 0);
  const buckets: Array<60 | 90 | 120> = [90, 120, 60];
  const stories = Array.from({ length: count }, (_, index) => ({
    index,
    time_allocation: buckets[index % buckets.length] as 60 | 90 | 120,
    comedy_angle: index % 2 === 0 ? "wry aside on the hype-to-substance ratio" : null,
  }));
  return {
    stories,
    cold_open_idea:
      count > 0
        ? "Open on FLINT mispronouncing a model name; CLAIRE corrects him deadpan."
        : null,
  };
}

function mockEditorOutput(ctx: EditorMockContext) {
  // The mock editor is a clean line-editor: it approves a structurally valid,
  // in-range draft verbatim so the deterministic run reaches READY.
  const script = ctx?.script ?? "";
  return {
    corrected_script: script,
    changes: ["Normalized spacing around section markers."],
    hallucinations: [],
    approved: true,
  };
}

function mockWriterOutput(ctx: WriterMockContext) {
  const brief = ctx?.brief;
  const stories = brief?.selectedStories ?? [];
  const deepDives = brief?.deepDivePicks ?? [];
  const script = buildScript(stories, deepDives, brief?.coldOpenIdea ?? null);
  return {
    script,
    title: stories.length
      ? `Context Window — ${stories.length} stories from the AI frontier`
      : "Context Window — quiet news day",
    description:
      "A two-host rundown of today's AI news: rapid-fire headlines, a few deep dives, and the usual friendly skepticism.",
    story_count: stories.length,
    deep_dive_picks: deepDives.map((s) => s.title),
  };
}

/** Builds a structurally valid, in-range two-host script deterministically. */
function buildScript(
  stories: SelectedStory[],
  deepDives: SelectedStory[],
  coldOpen: string | null,
): string {
  const lines: string[] = [];

  lines.push("# SECTION: Cold Open");
  lines.push(
    `FLINT: Howdy folks, welcome back to Context Window — the show where we read the AI news so you don't have to.`,
  );
  lines.push(
    `CLAIRE: ${coldOpen ?? "And where FLINT reads it slightly wrong before I fix it."} Let's get into it.`,
  );

  lines.push("# SECTION: Story Rapidfire");
  if (stories.length === 0) {
    lines.push(`FLINT: Slow news day, Claire. The feeds came back light.`);
    lines.push(`CLAIRE: It happens. We'll keep it short and honest rather than pad it out.`);
  }
  for (const story of stories) {
    lines.push(`FLINT: Next up — ${story.title}. Word from ${story.source}.`);
    lines.push(
      `CLAIRE: ${summarize(story.summary)} ${story.comedyAngle ? `Also, ${story.comedyAngle}.` : ""}`.trim(),
    );
    lines.push(
      `FLINT: Why should a working engineer care about this one, Claire?`,
    );
    lines.push(
      `CLAIRE: Because the practical takeaway is what matters, not the press release. Read past the headline before you rewire anything in production.`,
    );
  }

  lines.push("# SECTION: Read These");
  if (deepDives.length === 0) {
    lines.push(`FLINT: No deep dives flagged today — nothing crossed the coverage bar.`);
    lines.push(`CLAIRE: Better to recommend nothing than to recommend noise.`);
  }
  for (const dive of deepDives) {
    lines.push(`FLINT: Put this one on your reading list — ${dive.title}.`);
    lines.push(
      `CLAIRE: Worth the time. It's the rare piece that shows its work instead of just its conclusions.`,
    );
  }

  lines.push("# SECTION: Sign-off");
  lines.push(
    `FLINT: That's the window for today. I'm FLINT.`,
  );
  lines.push(
    `CLAIRE: And I'm CLAIRE. Stay curious, stay skeptical, and we'll see you next weekday.`,
  );

  // Pad with in-character filler to land within the valid word range.
  padToTargetWords(lines);
  return lines.join("\n");
}

function summarize(summary: string): string {
  const trimmed = summary.trim();
  if (!trimmed) return "Details are thin, but here's the shape of it.";
  return trimmed.length > 240 ? `${trimmed.slice(0, 237)}...` : trimmed;
}

function wordCount(lines: string[]): number {
  return countWords(lines.join("\n"));
}

/** Appends alternating host filler lines until the script is in target range. */
function padToTargetWords(lines: string[]): void {
  const target = config.script.targetWords;
  const fillers: Array<[string, string]> = [
    [
      "FLINT: Break it down for the folks who only skimmed the abstract, Claire.",
      "CLAIRE: The claim is bigger than the benchmark. Reproduce it before you believe it, and mind the eval set it was tuned against.",
    ],
    [
      "FLINT: And what would you actually change on Monday because of it?",
      "CLAIRE: Probably nothing yet. Watch it for a release cycle, then decide. Hype compounds faster than capability does.",
    ],
    [
      "FLINT: Give me the one-sentence version for the group chat.",
      "CLAIRE: Promising direction, unproven at scale, and the cost curve still has the final say.",
    ],
    [
      "FLINT: Who does this actually help — researchers, or the folks shipping product?",
      "CLAIRE: Researchers first, product eventually. The gap between a paper and a dependency you can trust is usually a year of quiet bug-fixing.",
    ],
    [
      "FLINT: What's the catch nobody's putting in the headline?",
      "CLAIRE: Latency and cost, same as ever. The demo runs on someone else's very expensive cluster.",
    ],
    [
      "FLINT: If you had to bet, does this age well or age fast?",
      "CLAIRE: Ages fast unless the data pipeline behind it is boring and reproducible. Boring is what survives contact with production.",
    ],
    [
      "FLINT: Steelman it for me — why might the optimists be right?",
      "CLAIRE: Because the trend line has embarrassed skeptics before. I just want the error bars printed next to the excitement.",
    ],
    [
      "FLINT: And the failure mode a working engineer should watch for?",
      "CLAIRE: Silent regressions. It looks fine in the eval and quietly falls over on the long tail you didn't sample.",
    ],
  ];
  let i = 0;
  // Insert filler just before the Sign-off section to preserve structure order.
  const signoffIndex = lines.lastIndexOf("# SECTION: Sign-off");
  const insertAt = signoffIndex >= 0 ? signoffIndex : lines.length;
  while (wordCount(lines) < target) {
    const pair = fillers[i % fillers.length]!;
    lines.splice(insertAt, 0, pair[0], pair[1]);
    i += 1;
    // Safety valve: never exceed a hard ceiling of filler insertions.
    if (i > 2000) break;
  }
}

/**
 * Deterministic pseudo-embedding: a unit-normalized 1536-d vector derived from
 * the text. Identical text ⇒ identical vector (cosine distance 0), so exact
 * repeats dedup correctly in mock mode.
 */
export function mockEmbedding(text: string, dim: number): number[] {
  const seedString = text.trim().toLowerCase();
  const vector = new Array<number>(dim);
  let h = 2166136261 >>> 0; // FNV-1a seed
  for (let i = 0; i < seedString.length; i += 1) {
    h ^= seedString.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let state = h === 0 ? 1 : h;
  let sumSq = 0;
  for (let i = 0; i < dim; i += 1) {
    // xorshift32 PRNG seeded deterministically from the text hash.
    state ^= state << 13;
    state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5;
    state >>>= 0;
    const v = state / 0xffffffff - 0.5;
    vector[i] = v;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq) || 1;
  for (let i = 0; i < dim; i += 1) vector[i] = vector[i]! / norm;
  return vector;
}
