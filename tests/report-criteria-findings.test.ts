import { describe, expect, it } from "vitest";
import { guidelineRows } from "@/lib/report-to-rcm";
import type { ReportPayload } from "@/types";

// The criteria table reads findings first: "Not enough data" is only for an engine that did not run and produced nothing.
const base = (over: Record<string, unknown>) =>
  ({ meta: { tier: 1 }, findings: [], checks: [], ...over }) as unknown as ReportPayload;

const finding = {
  id: "f1",
  engine: "icd10",
  category: "coverage",
  title: "Diagnosis not covered",
  detail: "",
  severity: "high",
  direction: "overcode",
  dollar_impact: 0,
  fix: null,
};

const icd10Row = (p: ReportPayload) =>
  guidelineRows(p).find((r) => r[0] === "ICD-10 / LCD coverage");

describe("criteria rows", () => {
  it("reports findings even when the engine job is not done", () => {
    const row = icd10Row(
      base({
        findings: [finding],
        checks: [{ engine: "icd10", status: "running", message: "Still running" }],
      }),
    );
    expect(row?.[3]).not.toBe("Not enough data");
    expect(row?.[3]).toBe("Issues");
    expect(row?.[2]).toContain("Diagnosis not covered");
  });

  it("says not in scope when the engine did not run and found nothing", () => {
    const row = icd10Row(
      base({ checks: [{ engine: "icd10", status: "pending", message: "Not in this audit" }] }),
    );
    expect(row?.[3]).toBe("Not in this audit's scope");
    expect(row?.[2]).toBe("Not in this audit");
  });

  it("says OK when the engine ran and found nothing", () => {
    const row = icd10Row(base({ checks: [{ engine: "icd10", status: "done", message: "" }] }));
    expect(row?.[3]).toBe("OK");
  });
});
