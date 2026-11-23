import { expect, it } from "vitest";
import { arSnapshot, pendingExclusionCount } from "@/lib/report-display";
import type { ReportPayload } from "@/types";

export const syntheticReport = {
  meta: { run_id: "44444444-4444-4444-8444-444444444444", tier: 1, practice: "Summit Dermatology Partners", specialty: "Dermatology", period_start: "2025-10-01", period_end: "2026-09-30", generated_at: "2026-11-12T16:12:59Z", data_warning: "Synthetic TEST preview only", baseline_run_id: null, ref_versions: {} },
  headline: { usd: 22210.2, label: "Estimated annual revenue opportunity", buckets: { aged_ar_at_risk_usd: 2700, bundling_denials_avoidable_usd: 4491.54, em_undercoding_usd: 0, preventable_future_denials_usd: 7988.31, recoverable_denials_usd: 1923.77, underpayments_usd: 5106.58 }, compliance: { high: 8, medium: 9 } },
  kpis: [{ key: "ar_over_90", label: "A/R over 90 days", value: 21.2, status: "bad", unit: "%", benchmark: "Under 15%" }],
  checks: ["ar", "denials", "ncci", "exclusion", "underpayment"].map(engine => ({ engine, status: "done", message: null })),
  revenue_cycle: { status: "ok", ar_as_of: "2026-09-30", total_ar: 66000, ar_buckets: [31000,14000,7000,5000,9000].map((balance,i) => ({ bucket: ["0-30","31-60","61-90","91-120","120+"][i], balance })), ar_by_payer: [15000,8000,4500,3500,7000].map((balance,i) => ({ payer: "Blue Cross", bucket: ["0-30","31-60","61-90","91-120","120+"][i], balance })).concat([16000,6000,2500,1500,2000].map((balance,i) => ({ payer: "Medicare", bucket: ["0-30","31-60","61-90","91-120","120+"][i], balance }))), collections_trend: [] },
  compliance: { exclusion: { status: "review", message: null, people: Array.from({length:12},(_,i) => ({ name: `Synthetic person ${i}`, result: i < 2 ? "under_review" : "clear" })) }, enrollment: { providers: [], note: null } },
  denials: { status: "ok", recoverable_usd: 1923.77, timely_filing_lines: 2, by_payer: [], top_reasons: [], trend: [], preventable_share_pct: 100 },
  underpayments: { lines: 130, period_usd: 861.02, annualized_usd: 5106.58, by_payer: [], by_cpt: [], payers_without_contract: [] },
  findings: [{ id:"one", engine:"underpayment", category:"underpaid", title:"Payments below expected allowance", detail:"Recorded variance $1103.45", severity:"high", direction:"lost_revenue", dollar_impact: 5106.58, priority:3, fix:"Review payer allowance", provider:null }, { id:"two", engine:"denials", category:"recoverable", title:"Recoverable denials", detail:"Synthetic only", severity:"medium", direction:"lost_revenue", dollar_impact:1923.77, priority:2, fix:"Review claim evidence", provider:null }, { id:"three",engine:"ar", category:"aging", title:"Aged A/R", detail:"Old balance $9000.00", severity:"medium", direction:"lost_revenue", dollar_impact:2700, priority:1, fix:"Review balances", provider:null }],
  narrative: { source:"unavailable", paragraphs:[], next_steps:[] },
  workflow: { score:70, band:"watch", source:"synthetic", top_answers:[] }, coding:{ em:[],mod25:[],mod59:[] }, bundling:{status:"ok",ptp_pairs_without_modifier:0,mue_encounters:0,findings:[]},scorecards:[],action_plan:[],disclaimer:"Synthetic TEST only; not a released report",
} as unknown as ReportPayload;

it("projects exactly $9,000 into 120+ payer totals, not $14,000 from 91-120 plus 120+", () => {
  const { payers, buckets } = arSnapshot(syntheticReport);
  expect([...payers.values()].reduce((sum,payer) => sum+payer.old,0)).toBe(9000);
  expect(buckets.map(bucket => bucket.balance)).toEqual([31000,14000,7000,5000,9000]);
});
it("preserves all five aging buckets including zero balances", () => {
  const p=structuredClone(syntheticReport);p.revenue_cycle.ar_buckets=[];
  expect(arSnapshot(p).buckets.map(bucket=>bucket.balance)).toEqual([0,0,0,0,0]);
});
it("counts the two pending matches separately from ten clear people", () => {
  expect(pendingExclusionCount(syntheticReport)).toBe(2);
  const p=structuredClone(syntheticReport);p.compliance.exclusion.people.forEach(person=>{person.result="clear"});
  expect(pendingExclusionCount(p)).toBe(0);
});