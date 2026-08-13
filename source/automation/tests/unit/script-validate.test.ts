import { test, expect, describe } from "bun:test";
import {
  countWords,
  validateLinePrefixes,
  validateStructure,
  validateScript,
} from "@/lib/script/validate";

const VALID_SKELETON = [
  "# SECTION: Cold Open",
  "FLINT: Howdy.",
  "CLAIRE: Hello.",
  "# SECTION: Story Rapidfire",
  "FLINT: Story one.",
  "CLAIRE: Indeed.",
  "# SECTION: Read These",
  "FLINT: Read this.",
  "CLAIRE: Worth it.",
  "# SECTION: Sign-off",
  "FLINT: Bye.",
  "CLAIRE: Bye.",
].join("\n");

describe("BC-03 script validation (TC_EPIC06_*)", () => {
  test("counts whitespace tokens, excluding bare '#'", () => {
    expect(countWords("FLINT: one two three")).toBe(4); // FLINT: one two three
  });

  test("line prefixes: only CLAIRE:/FLINT:/# SECTION: allowed", () => {
    expect(validateLinePrefixes(VALID_SKELETON).valid).toBe(true);
    const bad = validateLinePrefixes("FLINT: ok\nNARRATOR: nope");
    expect(bad.valid).toBe(false);
    expect(bad.offending).toContain("NARRATOR: nope");
  });

  test("structure requires the 4 sections in order", () => {
    expect(validateStructure(VALID_SKELETON).valid).toBe(true);
    const missing = validateStructure("# SECTION: Cold Open\nFLINT: hi");
    expect(missing.valid).toBe(false);
    expect(missing.missing).toContain("Sign-off");
  });

  test("validateScript flags an out-of-range word count", () => {
    const result = validateScript(VALID_SKELETON); // ~20 words → below 2000
    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toContain("below minimum");
  });
});
