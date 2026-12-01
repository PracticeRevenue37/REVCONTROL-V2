import type { ReportPayload } from "@/types";
import { reportHeadline } from "./headline";
import { practiceScore } from "./insights";
import { groupReportFindings } from "./report-finding-groups";
import { reportWording } from "./report-wording";

export const AR_BUCKETS = ["0-30", "31-60", "61-90", "91-120", "120+"] as const;
export const pendingExclusionCount = (p: ReportPayload) =>
  (p.compliance?.exclusion?.people ?? []).filter(person => /^(under_review|possible|pending|review|match|possible_match|needs_review)$/i.test(person.result)).length;

export function arSnapshot(p: ReportPayload) {
  const rc = p.revenue_cycle;
  const buckets = AR_BUCKETS.map(bucket => ({ bucket, balance: (rc?.ar_buckets ?? []).filter(row => row.bucket === bucket).reduce((sum, row) => sum + Number(row.balance), 0) }));
  const payers = new Map<string, { bal: number; old: number }>();
  for (const row of rc?.ar_by_payer ?? []) {
    const payer = payers.get(row.payer) ?? { bal: 0, old: 0 };
    payer.bal += Number(row.balance);
    if (row.bucket === "120+") payer.old += Number(row.balance);
    payers.set(row.payer, payer);
  }
  return { buckets, payers };
}

export const reportPrintTitle = (practice: string, date: string) => `${practice} - RevControl Audit - ${date.slice(0, 10)}`;

export function reportSummary(p: ReportPayload): string[] {
  if (p.narrative?.source === "claude" && p.narrative.paragraphs?.length) return p.narrative.paragraphs.map(reportWording);
  const score = practiceScore(p).total;
  const top = groupReportFindings((p.findings ?? []).filter(f => f.direction !== "info"), p.no_payer_response)
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || Number(b.dollar_impact) - Number(a.dollar_impact)).slice(0, 3);
  const headline = reportHeadline(p);
  return [
    `${p.meta.practice}: estimated opportunity ${headline === null ? "not assessed" : `$${Number(headline).toLocaleString("en-US", { maximumFractionDigits: 2 })}`}.${score === null ? "" : ` Practice score: ${score}/100.`}`,
    ...(top.length ? [`Top priorities: ${top.map(f => f.title).join("; ")}.`] : []),
  ];
}