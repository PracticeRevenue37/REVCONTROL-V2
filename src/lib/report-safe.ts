import type { ReportPayload } from "@/types";

const rows = <T>(value: T[] | null | undefined): T[] =>
  Array.isArray(value) ? value.filter((row) => row !== null && row !== undefined) : [];

/** Presentation only: tolerate absent sections without inventing figures or unredacting Free reports. */
export function safeReport(p: ReportPayload): ReportPayload {
  const rc: Partial<ReportPayload["revenue_cycle"]> | null = p.revenue_cycle;
  const d: Partial<ReportPayload["denials"]> | null = p.denials;
  const u: Partial<ReportPayload["underpayments"]> | null = p.underpayments;
  const c: Partial<ReportPayload["coding"]> | null = p.coding;
  const b: Partial<ReportPayload["bundling"]> | null = p.bundling;
  const ex: Partial<ReportPayload["compliance"]["exclusion"]> | undefined = p.compliance?.exclusion;
  const en: Partial<ReportPayload["compliance"]["enrollment"]> | undefined = p.compliance?.enrollment;
  const s = p.supplemental_audit;
  return {
    ...p,
    kpis: rows(p.kpis), findings: rows(p.findings), checks: rows(p.checks),
    action_plan: rows(p.action_plan),
    scorecards: rows(p.scorecards).map((v) => ({ ...v, top_issues: rows(v.top_issues),
      em_distribution: Array.isArray(v.em_distribution)
        ? v.em_distribution.map((e) => ({ ...e, share_pct: e.share_pct ?? {} }))
        : v.em_distribution,
    })),
    revenue_cycle: { status: "insufficient_data", ar_as_of: null, total_ar: null, ...rc,
      ar_buckets: rows(rc?.ar_buckets), ar_by_payer: rows(rc?.ar_by_payer), collections_trend: rows(rc?.collections_trend) },
    denials: { status: "insufficient_data", preventable_share_pct: null, recoverable_usd: null, timely_filing_lines: null, ...d,
      by_payer: rows(d?.by_payer), top_reasons: rows(d?.top_reasons), trend: rows(d?.trend) },
    underpayments: { lines: null, period_usd: null, annualized_usd: null, note: null, ...u,
      by_payer: rows(u?.by_payer), by_cpt: rows(u?.by_cpt), payers_without_contract: rows(u?.payers_without_contract),
      calculation_lines: rows(u?.calculation_lines).map((v) => ({ ...v, steps: rows(v.steps) })) },
    coding: { mod25_practice_pct: null, mod25_threshold_pct: null, global_period_lines: null, note: null, ...c,
      em: rows(c?.em).map((v) => ({ ...v, share_pct: v.share_pct ?? {} })), mod25: rows(c?.mod25), mod59: rows(c?.mod59) },
    bundling: { status: "insufficient_data", ptp_pairs_without_modifier: null, bundling_avoidable_usd: null, mue_encounters: null, ...b, findings: rows(b?.findings) },
    compliance: {
      exclusion: { status: "insufficient_data", message: null, leie_version: null, ...ex, people: rows(ex?.people) },
      enrollment: { note: null, ...en, providers: rows(en?.providers).map((v) => ({ ...v, issues: rows(v.issues) })) },
    },
    workflow: p.workflow ?? {},
    ...(p.no_payer_response ? { no_payer_response: { ...p.no_payer_response, by_payer: rows(p.no_payer_response.by_payer) } } : {}),
    ...(p.quick_wins ? { quick_wins: { ...p.quick_wins, items: rows(p.quick_wins.items) } } : {}),
    ...(s ? { supplemental_audit: { ...s,
      rejections: { ...s.rejections, status: s.rejections?.status ?? "no_data", top_reasons: rows(s.rejections?.top_reasons) },
      patient_ar: { ...s.patient_ar, status: s.patient_ar?.status ?? "no_data", buckets: rows(s.patient_ar?.buckets), top_balances: rows(s.patient_ar?.top_balances) },
      adjustments: s.adjustments ?? { status: "no_data", records: 0 },
    } } : {}),
  };
}