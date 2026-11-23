import { describe, expect, it } from "vitest";
import { draftExportHelp, exportKind, EXPORT_RULES, DRAFT_SYSTEMS } from "../src/data/uploadHelp";

describe("vendor help follows existing checklist rules", () => {
  it("matches both supported alternatives to each required item", () => {
    expect(exportKind(["835"])).toBe("remittance");
    expect(exportKind(["payment_detail"])).toBe("remittance");
    expect(exportKind(["837P"])).toBe("claims");
    expect(exportKind(["charge_detail"])).toBe("claims");
    expect(exportKind(["ar_aging"])).toBe("ar_aging");
    expect(exportKind(["denial_report"])).toBe("denial_report");
  });
  it("keeps 12-month coverage with a 6-month minimum for payments and claims", () => {
    for (const kind of ["remittance", "claims"] as const) {
      expect(EXPORT_RULES[kind].months).toBe(12);
      expect(EXPORT_RULES[kind].minimumMonths).toBe(6);
    }
  });
  it("keeps A/R as a current snapshot and denials optional", () => {
    expect(EXPORT_RULES.ar_aging.dateBasis).toBe("current snapshot");
    expect(EXPORT_RULES.ar_aging.months).toBeNull();
    expect(EXPORT_RULES.denial_report.required).toBe(false);
    expect(EXPORT_RULES.remittance.required).toBe(true);
    expect(EXPORT_RULES.claims.required).toBe(true);
    expect(EXPORT_RULES.ar_aging.required).toBe(true);
  });
  it("keeps fee schedules and staff rosters optional without adding audit prerequisites", () => {
    expect(EXPORT_RULES.fee_schedule.required).toBe(false);
    expect(EXPORT_RULES.staff_roster.required).toBe(false);
    expect(Object.values(EXPORT_RULES).filter(rule => rule.required)).toHaveLength(3);
  });
  it("covers all requested vendors and only matching reports", () => {
    for (const system of DRAFT_SYSTEMS)
      for (const type of ["835","837P","ar_aging","denial_report"])
        expect(draftExportHelp(system,[type])?.kind).toBe(exportKind([type]));
    expect(draftExportHelp("Other",["835"])).toBeNull();
    expect(draftExportHelp("Nextech",["staff_roster"])).toBeNull();
  });
});