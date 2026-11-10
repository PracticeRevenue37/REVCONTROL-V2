import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { passes, score } from "../tools/ai_regression_score";

const set = JSON.parse(readFileSync("tests/fixtures/ai_regression_set.json", "utf8"));

describe("AI regression scoring", () => {
  test("accepts exactly 90% E/M and 95% procedures", () => {
    expect(
      passes(
        { em_pct: 90, procedure_pct: 95, em_total: 100, procedure_total: 100, failed_cases: 0 },
        set.targets,
      ),
    ).toBe(true);
  });
  test("rejects 89.9% E/M with procedures passing", () => {
    expect(
      passes(
        { em_pct: 89.9, procedure_pct: 95, em_total: 1000, procedure_total: 100, failed_cases: 0 },
        set.targets,
      ),
    ).toBe(false);
  });
  test("rejects 94.9% procedures with E/M passing", () => {
    expect(
      passes(
        { em_pct: 90, procedure_pct: 94.9, em_total: 100, procedure_total: 1000, failed_cases: 0 },
        set.targets,
      ),
    ).toBe(false);
  });
  test("does not round 89.95% up to the E/M threshold", () => {
    const good = {
      expected: { em: "99213", procedures: ["11102"] },
      billedEm: "99213",
      review: {
        em_review: { variance: "match" },
        procedure_review: [{ billed_cpt: "11102", variance: "match" }],
      },
    };
    const bad = {
      ...good,
      review: { ...good.review, em_review: { variance: "overcoded", supported_code: "99212" } },
    };
    expect(passes(score([...Array(1799).fill(good), ...Array(201).fill(bad)]), set.targets)).toBe(
      false,
    );
  });
  test("PRD targets are E/M 90% and procedure codes 95%", () => {
    expect(set.targets).toEqual({ em_pct: 90, procedure_pct: 95 });
  });
  test("perfect answers pass", () => {
    const cases = set.encounters.map(
      (e: { expected: { em: string; procedures: string[] }; billed_lines: { cpt: string }[] }) => ({
        expected: e.expected,
        billedEm: e.billed_lines[0].cpt,
        review: {
          em_review: { variance: "overcoded", supported_code: e.expected.em },
          procedure_review: e.expected.procedures.map((p: string) => ({
            billed_cpt: p,
            variance: "match",
          })),
        },
      }),
    );
    const s = score(cases);
    expect(s.em_pct).toBe(100);
    expect(passes(s, set.targets)).toBe(true);
  });
  test("E/M agreement of 89% fails", () => {
    const ok = {
      expected: { em: "99213", procedures: [] },
      billedEm: "99213",
      review: { em_review: { variance: "match" } },
    };
    const bad = {
      ...ok,
      review: { em_review: { variance: "overcoded", supported_code: "99212" } },
    };
    const s = score([...Array(89).fill(ok), ...Array(11).fill(bad)]);
    expect(s.em_pct).toBe(89);
    expect(passes(s, set.targets)).toBe(false);
  });
  test("procedure agreement of 94% fails even with perfect E/M", () => {
    const mk = (hit: boolean) => ({
      expected: { em: null, procedures: ["11102"] },
      billedEm: null,
      review: { procedure_review: hit ? [{ billed_cpt: "11102", variance: "match" }] : [] },
    });
    const s = score([...Array(94).fill(mk(true)), ...Array(6).fill(mk(false))]);
    expect(s.procedure_pct).toBe(94);
    expect(passes(s, set.targets)).toBe(false);
  });
  test("fixture notes are marked synthetic", () => {
    for (const e of set.encounters) expect(e.note).toContain("SYNTHETIC TEST RECORD");
  });
  test("extra unsupported procedure predictions reduce accuracy", () => {
    const s = score([
      {
        expected: { em: null, procedures: ["11102"] },
        billedEm: null,
        review: {
          procedure_review: [
            { billed_cpt: "11102", variance: "match" },
            { billed_cpt: "17000", variance: "match" },
          ],
        },
      },
    ]);
    expect(s.procedure_pct).toBe(50);
  });
});
