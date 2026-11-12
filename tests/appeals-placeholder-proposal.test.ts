import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const proposed = readFileSync("docs/reviews/2026-11-12-appeals-placeholder/proposed.sql", "utf8");
const undo = readFileSync("docs/reviews/2026-11-12-appeals-placeholder/undo.sql", "utf8");
const sqlPattern = proposed.match(/regexp_replace\(p_text, '([^']+)'/)?.[1];
if (!sqlPattern) throw new Error("Missing proposed save expression");
const rejects = (value: string) => /[0-9]/.test(value.replace(new RegExp(sqlPattern, "g"), ""));

describe("unapplied Appeals placeholder proposal", () => {
  it("changes only the placeholder expression in the installed function", () => {
    const functionBody = (text: string) => text.slice(text.indexOf("CREATE OR REPLACE FUNCTION"));
    expect(functionBody(proposed)).toBe(functionBody(undo).replace("[A-Z_]+", "[A-Z][A-Z0-9_]*"));
  });
  it.each(["{{ICD10}}", "{{CPT2_CODE}}", "Diagnosis {{ICD10}} and {{CPT}}", "{{A}}"])(
    "accepts valid digit-containing placeholder %s",
    (text) => {
      expect(rejects(text)).toBe(false);
    },
  );
  it.each(["Procedure 99213", "{{ICD10}} plus 25", "{{icd10}}", "{ICD10}", "{{ICD-10}}", "{{2024}}", "{{2CPT}}", "{{_ICD10}}"])(
    "rejects digits outside valid placeholders in %s",
    (text) => {
      expect(rejects(text)).toBe(true);
    },
  );
});
