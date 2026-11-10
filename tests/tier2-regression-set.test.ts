import { expect, it } from "vitest";
import set from "../docs/tier2_regression_set.json";
import { regressionSetSchema, syntheticClinicalNote } from "../tools/tier2-regression-set";

it("accepts the supplied 204 unique synthetic cases", () => {
  expect(regressionSetSchema.parse(set).cases).toHaveLength(204);
});
it.each([
  ["overcoded_em", 52],
  ["undercoded_em", 45],
  ["unsupported_mod25", 69],
] as const)("retains the supplied %s answer count", (type, count) => {
  expect(set.cases.filter((c) => c.expected[type]).length).toBe(count);
});
it("rejects relabelled answers", () => {
  const changed = structuredClone(set);
  changed.cases[0].expected.overcoded_em = true;
  expect(regressionSetSchema.safeParse(changed).success).toBe(false);
});
it("rejects notes without the synthetic marker", () => {
  const changed = structuredClone(set);
  changed.cases[0].note_text = "Unmarked note";
  expect(regressionSetSchema.safeParse(changed).success).toBe(false);
});
it("excludes fictional identifying fields from provider notes", () => {
  const cleaned = syntheticClinicalNote(set.cases[0].note_text);
  expect(cleaned).not.toMatch(
    /^(Patient|DOB|Account|Phone|Address|Rendering provider|Electronically signed):/m,
  );
  expect(cleaned).toContain("Problems addressed: Two self-limited problems.");
});
