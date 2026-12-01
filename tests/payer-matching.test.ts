import { describe, expect, it, vi } from "vitest";
import { matchStandardPayer, normalizeFinancialClass } from "../src/lib/payer-matching";
import {
  chargeRowsToClaims,
  mapColumns,
  parse835,
  parse837P,
  paymentRowsToRecords,
} from "../src/backend/fns/parse-file.server";
import { refreshNpiLookups } from "../src/backend/fns/run-audit.server";

describe("Payer auto-detection & matching", () => {
  it("matches by exact EDI payer ID first and auto-confirms", () => {
    const m = matchStandardPayer({ name: "Custom Plan Name", payerIdEdi: "87726", financialClass: "CI" });
    expect(m.standardName).toBe("UnitedHealthcare");
    expect(m.confirmed).toBe(true);
    expect(m.matchSource).toBe("payer_id");
    expect(m.financialClass).toBe("Commercial");
  });

  it("matches by single alias when payer ID is absent or unknown", () => {
    const m = matchStandardPayer({ name: "Empire BCBS PPO", payerIdEdi: "ZZ999", financialClass: "BL" });
    expect(m.standardName).toBe("Blue Cross Blue Shield");
    expect(m.confirmed).toBe(true);
    expect(m.matchSource).toBe("alias");
    expect(m.financialClass).toBe("Blue Cross / Blue Shield");
  });

  it("leaves unknown or ambiguous multi-match payers unconfirmed ('Please confirm')", () => {
    const unknown = matchStandardPayer({ name: "Acme Regional Benefit Trust", financialClass: "CI" });
    expect(unknown.standardName).toBeNull();
    expect(unknown.confirmed).toBe(false);
    expect(unknown.matchSource).toBe("none");

    const ambiguous = matchStandardPayer({ name: "Aetna Cigna Joint Network" });
    expect(ambiguous.standardName).toBeNull();
    expect(ambiguous.confirmed).toBe(false);
    expect(ambiguous.matchSource).toBe("none");
  });

  it("extracts payer name, REF*2U payer ID, and CLP06 financial class from X12 835", () => {
    const edi = [
      "ISA*00*          *00*          *ZZ*SENDER         *ZZ*RECEIVER       *261101*1200*^*00501*000000001*0*P*:~",
      "GS*HP*SENDER*RECEIVER*20261101*1200*1*X*005010X221A1~",
      "ST*835*0001~",
      "BPR*I*100.00*C*ACH*CCP*01*000000000*DA*000000000*1234567890**01*000000000*DA*000000000*20261101~",
      "TRN*1*CHK100*1234567890~",
      "N1*PR*AETNA LIFE INSURANCE~",
      "REF*2U*60054~",
      "N1*PE*TEST CLINIC*XX*1234567893~",
      "CLP*CLM-1*1*150.00*100.00*0*CI*ICN1~",
      "SVC*HC:99213*150.00*100.00**1~",
      "SE*10*0001~",
    ].join("");
    const recs = parse835(edi);
    expect(recs).toHaveLength(1);
    expect(recs[0]?.payer).toBe("AETNA LIFE INSURANCE");
    expect(recs[0]?.payer_id_edi).toBe("60054");
    expect(recs[0]?.financial_class).toBe("Commercial");
  });

  it("extracts NM1*PR payer name/ID and SBR09 financial class from X12 837P", () => {
    const edi = [
      "ISA*00*          *00*          *ZZ*SENDER         *ZZ*RECEIVER       *261101*1200*^*00501*000000001*0*P*:~",
      "GS*HC*SENDER*RECEIVER*20261101*1200*1*X*005010X222A1~",
      "ST*837*0001*005010X222A1~",
      "BHT*0019*00*1*20261101*1200*CH~",
      "HL*1**20*1~",
      "NM1*85*2*TEST PRACTICE*****XX*1234567893~",
      "HL*2*1*22*0~",
      "SBR*P*18*******MB~",
      "NM1*IL*1*DOE*JANE****MI*SUB123~",
      "NM1*PR*2*MEDICARE PART B*****PI*13202~",
      "CLM*CLM-2*150***11:B:1*Y*A*Y*Y~",
      "HI*ABK:H903~",
      "SV1*HC:99213*150*UN*1***1~",
      "DTP*472*D8*20261015~",
      "SE*13*0001~",
    ].join("");
    const claims = parse837P(edi);
    expect(claims).toHaveLength(1);
    expect(claims[0]?.payer).toBe("MEDICARE PART B");
    expect(claims[0]?.payer_id_edi).toBe("13202");
    expect(claims[0]?.financial_class).toBe("Medicare Part B");
  });

  it("maps MC filing indicator to Medicaid and sets payer_type even for unknown regional payers", () => {
    const mercy = matchStandardPayer({
      name: "MERCY CARE AHCCCS",
      payerIdEdi: "86052",
      financialClass: "MC",
    });
    expect(mercy.financialClass).toBe("Medicaid");
    expect(mercy.payerType).toBe("medicaid");
    expect(mercy.standardName).toBe("Medicaid");
    expect(mercy.confirmed).toBe(true);

    const regional = matchStandardPayer({
      name: "DESERT REGIONAL HEALTH PLAN",
      payerIdEdi: "99123",
      financialClass: "MC",
    });
    expect(regional.financialClass).toBe("Medicaid");
    expect(regional.payerType).toBe("medicaid");
    expect(regional.confirmed).toBe(false);

    const edi = [
      "ISA*00*          *00*          *ZZ*SENDER         *ZZ*RECEIVER       *261101*1200*^*00501*000000001*0*P*:~",
      "GS*HC*SENDER*RECEIVER*20261101*1200*1*X*005010X222A1~",
      "ST*837*0001*005010X222A1~",
      "BHT*0019*00*1*20261101*1200*CH~",
      "HL*1**20*1~",
      "NM1*85*2*TEST PRACTICE*****XX*1234567893~",
      "HL*2*1*22*0~",
      "SBR*P*18*******MC~",
      "NM1*IL*1*DOE*JANE****MI*SUB123~",
      "NM1*PR*2*MERCY CARE AHCCCS*****PI*86052~",
      "CLM*CLM-MC-1*150***11:B:1*Y*A*Y*Y~",
      "HI*ABK:J069~",
      "SV1*HC:99213*150*UN*1***1~",
      "DTP*472*D8*20261015~",
      "SE*13*0001~",
    ].join("");
    const claims = parse837P(edi);
    expect(claims[0]?.financial_class).toBe("Medicaid");
    expect(normalizeFinancialClass(claims[0]?.financial_class).payerType).toBe("medicaid");

    const cases: [string, string][] = [
      ["MA", "medicare"],
      ["MB", "medicare"],
      ["MC", "medicaid"],
      ["16", "medicare_advantage"],
      ["BL", "commercial"],
      ["CI", "commercial"],
      ["HM", "commercial"],
      ["12", "commercial"],
      ["13", "commercial"],
      ["14", "commercial"],
      ["15", "commercial"],
      ["09", "self_pay"],
    ];
    for (const [code, expected] of cases) {
      expect(normalizeFinancialClass(code).payerType).toBe(expected);
    }
    expect(matchStandardPayer({ name: "Patient balance" }).payerType).toBe("self_pay");
    expect(matchStandardPayer({ name: "Patient (self-pay balance)" }).payerType).toBe("self_pay");
  });

  it("extracts payer ID and financial class from charge and payment spreadsheets", () => {
    const chargeRows = [
      ["Claim #", "Line #", "Patient Acct", "DOS", "Rendering NPI", "Payer", "Payer ID", "Financial Class", "CPT", "Charge"],
      ["C1", "1", "A1", "2026-10-01", "1234567893", "Humana Gold", "61102", "Medicare Advantage", "99213", "150"],
    ];
    const cMap = mapColumns(chargeRows, "charge_detail");
    const claims = chargeRowsToClaims(chargeRows.slice(1), cMap.map, 1, []);
    expect(claims[0]?.payer_id_edi).toBe("61102");
    expect(claims[0]?.financial_class).toBe("Medicare Advantage");

    const payRows = [
      ["Claim #", "Line #", "CPT", "Payer", "EDI Payer ID", "Fin Class", "Paid"],
      ["C1", "1", "99213", "Cigna PPO", "62308", "12", "110"],
    ];
    const pMap = mapColumns(payRows, "payment_detail");
    const pays = paymentRowsToRecords(payRows.slice(1), pMap.map, 1, []);
    expect(pays[0]?.payer_id_edi).toBe("62308");
    expect(pays[0]?.financial_class).toBe("PPO");
    expect(normalizeFinancialClass("16").payerType).toBe("medicare_advantage");
  });

  it("skips live CMS NPPES lookups for Test organizations", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const db = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () =>
              table === "organizations" ? { data: { is_test: true }, error: null } : { data: null, error: null },
            not: async () => ({ data: [{ npi: "1234567893" }], error: null }),
          }),
        }),
      }),
    };
    await refreshNpiLookups(db as never, "org-test-1");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});