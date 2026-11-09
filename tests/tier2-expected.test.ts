import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const fixture = JSON.parse(
  readFileSync(new URL("../docs/tier2_expected.json", import.meta.url), "utf8"),
);
type Encounter = {
  encounter_id: string;
  expected_result: string;
  primary_test_case: boolean;
  billed_em: string | null;
  supported_em: string | null;
  additional_expected_results: string[];
  provider_signature_present: boolean;
  time_documented_minutes: number | null;
};
const encounters: Encounter[] = fixture.encounters;

describe("Summit Tier 2 synthetic expected answers", () => {
  it("covers all 20 sampled encounters once for the requested run", () => {
    expect(fixture.run_id).toBe("2e95da86-0852-42d1-b39d-8e232a8d0e33");
    expect(encounters).toHaveLength(20);
    expect(new Set(encounters.map((e) => e.encounter_id)).size).toBe(20);
  });
  it("plants three fully supported E/M cases", () => {
    const cases = encounters.filter((e) => e.expected_result === "correct");
    expect(cases).toHaveLength(3);
    expect(cases.every((e) => e.billed_em === e.supported_em)).toBe(true);
  });
  it("plants three lower-than-billed cases", () => {
    const cases = encounters.filter((e) => e.expected_result === "overcoded");
    expect(cases).toHaveLength(3);
    expect(cases.every((e) => Number(e.supported_em) < Number(e.billed_em))).toBe(true);
  });
  it("plants two higher-than-billed cases", () => {
    const cases = encounters.filter((e) => e.expected_result === "undercoded");
    expect(cases).toHaveLength(2);
    expect(cases.every((e) => Number(e.supported_em) > Number(e.billed_em))).toBe(true);
  });
  it("includes two modifier cases, with the approved combined missing E/M case explicit", () => {
    const cases = encounters.filter((e) => e.expected_result === "missed_modifier");
    expect(cases).toHaveLength(2);
    const combined = cases.filter((e) => e.additional_expected_results.includes("missing_em"));
    expect(combined).toHaveLength(1);
    expect(combined[0]?.billed_em).toBeNull();
    expect(combined[0]?.supported_em).toBe("99213");
  });
  it("omits the signature in exactly one documentation case", () => {
    expect(encounters.filter((e) => !e.provider_signature_present)).toHaveLength(1);
    expect(encounters.find((e) => !e.provider_signature_present)?.expected_result).toBe(
      "documentation_issue",
    );
  });
  it("keeps nine extra encounters as supported controls", () => {
    expect(
      encounters.filter((e) => !e.primary_test_case && e.expected_result === "control_correct"),
    ).toHaveLength(9);
  });
});
