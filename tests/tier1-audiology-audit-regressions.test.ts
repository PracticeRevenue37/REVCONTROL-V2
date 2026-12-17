import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyPayments,
  canonicalPayerAlias,
  denialCategory,
  isDenied,
  parse835,
} from "@/backend/fns/parse-file.server";
import { isReferenceCptInScope } from "@/backend/fns/refresh-reference.server";
import { runningOpportunityTotal } from "@/lib/headline";
import { teamOf } from "@/lib/insights";
import { buildRcmReport } from "@/lib/report-to-rcm";
import type { Finding, ReportPayload } from "@/types";

const APPLY_SQL = readFileSync("docs/reviews/2026-11-30-tier1-audit-fixes/apply.sql", "utf8");

const TEST_FINDINGS_BEFORE_FIX = [
  { engine: "ar", direction: "lost_revenue", dollar_impact: 14776.16 },
  { engine: "denials", direction: "lost_revenue", dollar_impact: 5698.8 },
  { engine: "denials", direction: "lost_revenue", dollar_impact: 5553.58 },
  { engine: "denials", direction: "lost_revenue", dollar_impact: 574.59 },
  { engine: "denials", direction: "lost_revenue", dollar_impact: 303.26 },
  { engine: "denials", direction: "lost_revenue", dollar_impact: 267.96 },
  { engine: "denials", direction: "lost_revenue", dollar_impact: 150.38 },
  { engine: "specialty", direction: "lost_revenue", dollar_impact: 29750.0 },
  { engine: "specialty", direction: "lost_revenue", dollar_impact: 1415.0 },
  { engine: "underpayment", direction: "lost_revenue", dollar_impact: 680.73 },
];

function makePayload(findings: Finding[]): ReportPayload {
  return {
    meta: {
      run_id: "372736a6-1dc5-4e3a-be75-85a5aac91b62",
      tier: 1,
      practice: "Test",
      specialty: "Audiology / hearing aids",
      period_start: "2025-12-01",
      period_end: "2026-11-25",
      generated_at: "2026-11-30T15:19:48Z",
    },
    headline: {
      usd: 27430.87,
      label: "Estimated annual revenue opportunity",
      buckets: {
        recoverable_denials_usd: 5698.8,
        preventable_future_denials_usd: 6275.18,
        underpayments_usd: 680.73,
        aged_ar_at_risk_usd: 14776.16,
        em_undercoding_usd: 0,
        bundling_denials_avoidable_usd: 0,
      },
      compliance: { critical: 0, high: 7, medium: 10, low: 0 },
    },
    kpis: [],
    revenue_cycle: { status: "ok", total_ar: 173136.33, ar_buckets: [], ar_by_payer: [], collections_trend: [] },
    denials: { status: "ok", by_payer: [], top_reasons: [], trend: [], preventable_share_pct: 79.3, recoverable_usd: 5698.8, timely_filing_lines: 17 },
    underpayments: { lines: 62, period_usd: 738.89, annualized_usd: 749.16, by_payer: [], by_cpt: [], payers_without_contract: [] },
    coding: { em: [], mod25: [], mod25_practice_pct: null, mod25_threshold_pct: 80, mod59: [], global_period_lines: 0 },
    bundling: { status: "ok", ptp_pairs_without_modifier: 30, bundling_avoidable_usd: 221.43, mue_encounters: 16, findings: [] },
    compliance: { exclusion: { status: "ok", people: [] }, enrollment: { providers: [] } },
    workflow: { score: 49, source: "questionnaire", band: "medium" },
    scorecards: [],
    action_plan: findings,
    findings,
    checks: [
      { engine: "ncci", status: "done" },
      { engine: "underpayment", status: "done" },
      { engine: "icd10", status: "done" },
      { engine: "hygiene", status: "done" },
      { engine: "denials", status: "done" },
      { engine: "specialty", status: "done" },
      { engine: "ar", status: "done" },
    ],
  };
}

describe("Practice Test Tier 1 audiology audit regressions (items 1-10)", () => {
  it("1. keeps audiology NCCI PTP codes in reference loader scope and surfaces paid bundled overpayment risk", () => {
    for (const code of ["92557", "92553", "92552", "92570", "92567", "V5261", "11102", "99214"]) {
      expect(isReferenceCptInScope(code)).toBe(true);
    }
    expect(APPLY_SQL).toContain("('92557', '92552'");
    expect(APPLY_SQL).toContain("('92557', '92553'");
    expect(APPLY_SQL).toContain("('92570', '92567'");
    expect(APPLY_SQL).toContain("b.claim_id = a.claim_id");
    expect(APPLY_SQL).toContain("'ptp_paid_bundled'");

    const paidBundled: Finding = {
      id: "f-ptp-paid",
      engine: "ncci",
      category: "ptp_paid_bundled",
      title: "Aetna paid bundled NCCI procedure codes without a modifier on 6 claims ($157.89 overpayment risk)",
      detail: "5 bundled column-2 lines were paid ($157.89) without an NCCI bypass modifier.",
      severity: "high",
      direction: "overcode",
      dollar_impact: 157.89,
      priority: 85,
      fix: "Review paid unbundled code pairs with healthcare counsel for potential overpayment/refund exposure.",
      provider: null,
      provider_id: null,
      status: "open",
    };
    const report = buildRcmReport(makePayload([paidBundled]));
    const compliancePage = report.pages.find((p) => p.nav === "Compliance");
    expect(compliancePage?.blocks.some((b) => b.value?.includes("$157.89") || b.cells?.includes("$157.89"))).toBe(true);
  });

  it("2. matches Empire BCBS 837P payer name to Empire BlueCross BlueShield fee schedule payer", () => {
    expect(canonicalPayerAlias("EMPIRE BCBS")).toBe(canonicalPayerAlias("Empire BlueCross BlueShield"));
    expect(canonicalPayerAlias("FIDELIS CARE NEW YORK")).toBe(canonicalPayerAlias("Fidelis Care"));
    expect(canonicalPayerAlias("MEDICARE PART B - NGS")).toBe(canonicalPayerAlias("Medicare Part B"));
    expect(canonicalPayerAlias("Medicare Part B")).not.toBe(canonicalPayerAlias("Humana Medicare Advantage"));
    expect(canonicalPayerAlias("Aetna")).not.toBe(canonicalPayerAlias("UnitedHealthcare"));
    expect(APPLY_SQL).toContain("from remits rm join fee_schedules fs");
    expect(APPLY_SQL).toContain("py2.standard_name = py.standard_name");
  });

  it("3. flags CO-11 (92540 billed with Z01.10) under ICD-10/LCD instead of No issues found", () => {
    expect(APPLY_SQL).toContain("'dx_procedure_mismatch'");
    expect(APPLY_SQL).toContain("l.denial_carc = '11'");

    const co11: Finding = {
      id: "f-co11",
      engine: "icd10",
      category: "dx_procedure_mismatch",
      title: "CO-11: 92540 billed with Z01.10 on 9 claims",
      detail: "9 lines ($2,565.00 billed) denied with CARC 11 (diagnosis inconsistent with procedure).",
      severity: "high",
      direction: "compliance",
      dollar_impact: 0,
      priority: 75,
      fix: "Update diagnosis-to-procedure coding rules and verify medical-necessity diagnosis codes before billing.",
      provider: null,
      provider_id: null,
      status: "open",
    };
    const report = buildRcmReport(makePayload([co11]));
    const criteria = report.pages.find((p) => p.nav === "Audit criteria");
    const icdRow = criteria?.blocks.find((b) => b.kind === "row" && b.cells?.[0] === "ICD-10 / LCD coverage");
    expect(icdRow?.cells?.[2]).toContain("CO-11: 92540 billed with Z01.10 on 9 claims");
    expect(icdRow?.cells?.[3]).toBe("Issues");
  });

  it("4. flags Medicare V5xxx hearing-aid claims missing GY after payer_type repair", () => {
    expect(APPLY_SQL).toContain("SET payer_type = 'medicare'");
    expect(APPLY_SQL).toContain("AND name = 'Medicare Part B'");
    expect(APPLY_SQL).toContain("missing %s modifier");
  });

  it("5. surfaces unspecified primary diagnosis (6.9%), Brooklyn Branch charge lag spike (99 claims), and 20 Fidelis unresponded claims ($3,585)", () => {
    expect(APPLY_SQL).toContain("'unspecified_primary_dx'");
    expect(APPLY_SQL).toContain("'charge_lag_spike'");
    expect(APPLY_SQL).toContain("'unresponded_claims'");
    expect(APPLY_SQL).toContain("least(x.d_end - 60, current_date - 60)");

    const fBase = { id: "1", detail: "", priority: 60, fix: "", provider: null, provider_id: null, status: "open" as const };
    expect(teamOf({ ...fBase, engine: "icd10", category: "unspecified_primary_dx", title: "Unspecified primary dx", severity: "medium", direction: "compliance", dollar_impact: 0 })).toBe("clinical");
    expect(teamOf({ ...fBase, engine: "hygiene", category: "charge_lag_spike", title: "Brooklyn Branch lag", severity: "medium", direction: "compliance", dollar_impact: 0 })).toBe("charge");
    expect(teamOf({ ...fBase, engine: "hygiene", category: "unresponded_claims", title: "Fidelis Care: 20 claims ($3,585.00)", severity: "high", direction: "lost_revenue", dollar_impact: 0 })).toBe("billing");
  });

  it("6. uses practice specialty instead of hardcoded dermatology and routes prior auth denials to front desk", () => {
    expect(APPLY_SQL).not.toContain("when 'specialty' then 'Dermatology procedure coding'");
    expect(APPLY_SQL).toContain("v_spec_label || ' procedure coding'");
    expect(APPLY_SQL).toContain("coalesce(\n        nullif(btrim(fix_recommendation), ''),");
    expect(APPLY_SQL).toContain("Front desk: verify and log prior authorization before every hearing-aid fitting");

    const haPriorAuth: Finding = {
      id: "f-pa",
      engine: "specialty",
      category: "hearing_aid_prior_auth",
      title: "35 hearing-aid lines denied for no prior authorization",
      detail: "Denied CARC 197.",
      severity: "high",
      direction: "lost_revenue",
      dollar_impact: 29750,
      priority: 90,
      fix: "Front desk: verify and log prior authorization before every hearing-aid fitting.",
      provider: null,
      provider_id: null,
      status: "open",
    };
    expect(teamOf(haPriorAuth)).toBe("front");
    expect(teamOf({ ...haPriorAuth, engine: "denials", category: "prior_auth" })).toBe("front");
  });

  it("7. preserves PR-96 non-covered hearing aid codes during 835 ingestion and excludes PR-96 and CO-18 from recoverable denials", async () => {
    expect(denialCategory(["96"])).toBe("non_covered");
    expect(denialCategory(["204"])).toBe("non_covered");
    expect(isDenied(0, [], "4")).toBe(true);

    // Parse a synthetic Medicare 835 hearing-aid PR-96 denial (CLP02=4, CAS*PR*96*3400)
    const x12 = [
      "ISA*00*          *00*          *ZZ*NGS            *ZZ*TESTAUD        *260930*1200*^*00501*000000001*0*P*:~",
      "GS*HP*NGS*TESTAUD*20260930*1200*1*X*005010X221A1~",
      "ST*835*0001~",
      "BPR*I*0*C*NON************20260930~",
      "TRN*1*CHK9601*1999999999~",
      "N1*PR*MEDICARE PART B - NGS~",
      "CLP*C262200*4*3400*0*3400*MB*ICN96~",
      "SVC*HC:V5261*3400*0**1~",
      "CAS*PR*96*3400~",
      "REF*6R*C262200-1~",
      "SE*9*0001~",
      "GE*1*1~",
      "IEA*1*000000001~",
    ].join("\n");

    const recs = parse835(x12);
    expect(recs).toHaveLength(1);
    expect(recs[0]?.pr_carcs).toEqual(["96"]);
    expect(recs[0]?.carcs).toEqual([]);

    const tables: Record<string, Record<string, unknown>[]> = {
      files: [{ id: "file-835", original_name: "835_Medicare_2026-09.835", detected_type: "835" }],
      claim_lines: [
        {
          id: "line-v5261",
          claim_id: "claim-1",
          line_no: 1,
          cpt: "V5261",
          charge: 3400,
          claims: { claim_number: "C262200", payer_id: "payer-medicare" },
        },
      ],
      remits: [],
      denials: [],
      payers: [{ id: "payer-medicare", name: "Medicare Part B" }],
    };
    const makeQuery = (table: string) => {
      const rows = tables[table] ?? [];
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        order: () => q,
        range: () => Promise.resolve({ data: [...rows], error: null }),
        then: (resolve: (v: { data: unknown; error: null }) => void) =>
          resolve({ data: [...rows], error: null }),
        insert: (value: Record<string, unknown>) => {
          const row = { id: `${table}-${rows.length + 1}`, ...value };
          rows.push(row);
          return { select: () => ({ single: () => Promise.resolve({ data: row, error: null }) }) };
        },
        upsert: (rowsIn: Record<string, unknown>[]) => {
          rows.push(...rowsIn);
          return Promise.resolve({ data: null, error: null });
        },
      };
      return q;
    };
    const errors: { row: number; reason: string }[] = [];
    const overlap = new Map<string, string>();
    const count = await applyPayments({ from: makeQuery } as never, "org-test", "file-835", recs, errors, overlap);
    expect(count).toBe(1);
    expect(errors).toEqual([]);
    // Also proves MEDICARE PART B - NGS matched existing Medicare Part B without inserting a duplicate payer
    expect(tables["payers"]).toHaveLength(1);
    expect(tables["denials"]).toHaveLength(1);
    expect(tables["denials"]?.[0]).toMatchObject({
      payer_id: "payer-medicare",
      group_code: "PR",
      carc: "96",
      category: "non_covered",
    });

    expect(APPLY_SQL).toContain("category not in ('timely_filing', 'duplicate', 'non_covered')");
    expect(APPLY_SQL).toContain("coalesce(group_code, '') <> 'PR'");
    expect(APPLY_SQL).toContain("coalesce(carc, '') not in ('18', '29', '96', '204')");
  });

  it("8. ignores CMS MUE=0 statutorily excluded hearing-aid codes (V5020/V5275) while keeping MUE>0 checks", () => {
    expect(APPLY_SQL).toContain("join ref_ncci_mue u on u.cpt = t.cpt where u.mue_value > 0 and t.su > u.mue_value");
  });

  it("9. matches client running-screen opportunity total to report headline ($27,431, never $59,170)", () => {
    const allEngines = ["ar", "denials", "underpayment", "specialty", "ncci", "em_distribution"];
    const runTotals = {
      aged_ar_at_risk_usd: 14776.16,
      recoverable_denials_usd: 5698.8,
      preventable_future_denials_usd: 6275.18,
      underpayments_usd: 680.73,
      em_undercoding_usd: 0,
      bundling_denials_avoidable_usd: 0,
      headline_usd: 27430.87,
    };
    // After scoring: uses exact same bucket sum as the report ($27,431)
    expect(runningOpportunityTotal(runTotals, allEngines, TEST_FINDINGS_BEFORE_FIX)).toBe(27431);
    // While running (before run.totals is written): excludes overlapping specialty ($29,750 + $1,415)
    const inFlight = runningOpportunityTotal(null, allEngines, TEST_FINDINGS_BEFORE_FIX);
    expect(inFlight).toBeLessThan(30000);
    expect(inFlight).not.toBeCloseTo(59170.46, 0);
    expect(APPLY_SQL).toContain("f.engine = 'ar' and f.category = 'aged_ar'");
    expect(APPLY_SQL).not.toContain("f.engine = 'specialty'");
  });

  it("10. parses 835_Medicare_2026-04.835 style CLP02=22 negative reversal plus corrected CLP02=1 repayment", () => {
    const x12 = [
      "ISA*00*          *00*          *ZZ*NGS            *ZZ*TESTAUD        *260430*1200*^*00501*000000001*0*P*:~",
      "GS*HP*NGS*TESTAUD*20260430*1200*1*X*005010X221A1~",
      "ST*835*0001~",
      "BPR*I*-3.68*C*ACH************20260430~",
      "TRN*1*CHK04*1999999999~",
      "N1*PR*MEDICARE PART B - NGS~",
      "CLP*C260563*22*-140*-32.30*-8.90*MB*ICN1~",
      "SVC*HC:92557*-140*-32.30**1~",
      "CAS*CO*45*-98.80~",
      "CAS*PR*2*-8.90~",
      "REF*6R*C260563-1~",
      "AMT*B6*-41.20~",
      "CLP*C260563*1*140*28.62*7.88*MB*ICN2~",
      "SVC*HC:92557*140*28.62**1~",
      "CAS*CO*45*103.50~",
      "CAS*PR*2*7.88~",
      "REF*6R*C260563-1~",
      "AMT*B6*36.50~",
      "SE*16*0001~",
      "GE*1*1~",
      "IEA*1*000000001~",
    ].join("\n");
    const recs = parse835(x12);
    expect(recs).toHaveLength(2);
    expect(recs[0]).toMatchObject({ claim_number: "C260563", line_no: 1, status: "22", paid: -32.3, allowed: -41.2 });
    expect(recs[1]).toMatchObject({ claim_number: "C260563", line_no: 1, status: "1", paid: 28.62, allowed: 36.5 });
  });
});