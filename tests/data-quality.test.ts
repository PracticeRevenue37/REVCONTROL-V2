import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dqSummary, passedPct, suggestPayer, dqBand } from "../src/lib/data-quality";
import { npiProblem } from "../src/components/practice/ProvidersEditor";

const sql = readFileSync("drizzle/migrations/0033_data_quality_and_npi_integrity.sql", "utf8");

describe("data quality summary", () => {
  it("reads like the brief", () =>
    expect(dqSummary({ total_lines: 1913, passed_lines: 1875 })).toBe(
      "Based on 1,913 claim lines; 98% passed all checks",
    ));
  it("rounds down so it never overstates", () =>
    expect(passedPct({ total_lines: 1000, passed_lines: 999 })).toBe(99));
  it("no lines means 0%", () => expect(passedPct({ total_lines: 0, passed_lines: 0 })).toBe(0));
  it("bands", () => {
    expect(dqBand(95).label).toBe("High");
    expect(dqBand(75).label).toBe("Fair");
    expect(dqBand(40).label).toBe("Low");
  });
});

describe("provider NPI rules", () => {
  const others = [{ npi: "1245319599", active: true }];
  it("refuses a duplicate NPI in the practice", () =>
    expect(npiProblem("1245319599", true, others).error).toBe("This NPI is already added."));
  it("names the existing provider on duplicate NPI", () =>
    expect(
      npiProblem("1245319599", true, [
        { npi: "1245319599", active: true, full_name: "Dr. Sarah Mitchell" },
      ]).error,
    ).toBe("This NPI is already assigned to Dr. Sarah Mitchell."));
  it("refuses a bad check digit", () =>
    expect(npiProblem("1245319598", true, []).error).toMatch(/check digit/));
  it("requires an NPI for billing providers", () =>
    expect(npiProblem("", true, []).error).toMatch(/required for every billing provider/));
  it("allows no NPI for non-billing staff", () =>
    expect(npiProblem("", false, []).error).toBeUndefined());
  it("accepts a valid NPI", () => expect(npiProblem("1245319599", true, [])).toEqual({}));
  it("test NPIs are refused in production", () =>
    expect(npiProblem("1111111111", true, []).error).toBeDefined());
});

describe("upload check rules (database)", () => {
  it("flags future dates and dates older than 3 years", () => {
    expect(sql).toContain("m.dos > current_date");
    expect(sql).toContain("current_date - interval '3 years'");
  });
  it("flags zero/negative charges and paid > billed", () => {
    expect(sql).toContain("m.charge <= 0");
    expect(sql).toContain("m.paid > m.charge");
  });
  it("blocks only on missing required data", () => {
    const blocking = [...sql.matchAll(/array_append\(blocking, '(\w+)'\)/g)].map((m) => m[1]);
    expect(blocking).toEqual(["no_claim_lines", "files_missing_columns", "missing_charge"]);
  });
  it("refuses duplicate NPIs in the database", () =>
    expect(sql).toContain("RAISE EXCEPTION 'This NPI is already added'"));
});

describe("payer normalisation", () => {
  it("maps common names", () => {
    expect(suggestPayer("BCBS of Texas")).toBe("Blue Cross Blue Shield");
    expect(suggestPayer("UHC Choice Plus")).toBe("UnitedHealthcare");
    expect(suggestPayer("Medicare Part B - Novitas")).toBe("Medicare");
    expect(suggestPayer("Humana Medicare Advantage")).toBe("Humana");
    expect(suggestPayer("Acme Local Plan")).toBeNull();
  });
});
