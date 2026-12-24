import { reportHeadline } from "@/lib/headline";
import { pct as formatPct } from "@/lib/format";
import { safeReport } from "./report-safe";
import { dataReviewed } from "./report-data-reviewed";
import { denialReasonLabel, reportWording } from "./report-wording";
import { groupReportFindings } from "./report-finding-groups";
import {
  documentationCover,
  documentationGapLabel,
  documentationTitle,
  isDocumentationGap,
  reportCoverStats,
} from "@/lib/documentation-report";
import { UNDERPAYMENT_NOTE, underpaymentMoney } from "@/lib/underpayment-presentation";
import { recommendDenialAction } from "@/lib/denial-action";
import { arSnapshot, pendingExclusionCount, reportPrintTitle, reportSummary } from "./report-display";
import { denialCategoryLabel, fixClaimCount } from "./overview-v1";
/**
 * Converts an engine ReportPayload into the RcmAuditReport format used by the sample report design.
 * Only numbers already present in the payload are shown; missing sections say "Not enough data to assess".
 */
import type { RcmAuditReport, RcmBlock } from "@/data/demoHearingReport";
import type { Finding, ReportPayload } from "@/types";
import { BUCKET_LABEL, ENGINE_LABEL, usdCents } from "@/lib/format";
import { SUPPORT_EMAIL } from "@/lib/constants";
import {
  STATUS_LABEL,
  benchmarks,
  practiceScore,
  recoveryOutlook,
  roleActions,
  ROLE_LABEL,
  teamGaps,
  timedPlan,
  type Role,
} from "@/lib/insights";

export type AppealRow = {
  claim_number: string | null;
  dos: string | null;
  cpt: string | null;
  modifiers: string | null;
  payer: string | null;
  billed: number | null;
  allowed: number | null;
  paid: number | null;
  expected: number | null;
  variance: number | null;
  carc?: string | null;
  denial_category: string | null;
  appeal_deadline: string | null;
};
export type RcmAppendix = { denials: AppealRow[]; underpayments: AppealRow[] };

const NA = "Not available";
const money = (n: unknown) =>
  n === null || n === undefined || Number.isNaN(Number(n))
    ? "Not available"
    : `$${Math.round(Number(n)).toLocaleString("en-US")}`;
const num = (n: unknown) =>
  n === null || n === undefined ? "Not available" : Number(n).toLocaleString("en-US");
const pct = (n: unknown) => (n === null || n === undefined ? "Not available" : `${n}%`);
const cap = (s?: string | null) => s ? s.charAt(0).toUpperCase() + s.slice(1) : "Not available";

/** Print copy: a documentation gap shows its at-risk amount, never a severity (same rule as the web report). */
export function findingHead(f: { engine: string; direction: string; severity?: string | null; dollar_impact: number }): string {
  if (isDocumentationGap(f)) return documentationGapLabel(f.dollar_impact);
  return `${cap(f.severity)}${Number(f.dollar_impact) > 0 ? ` · ${f.engine === "denials" ? "Estimate " : ""}${money(f.dollar_impact)}` : ""}`;
}

/** Severity cell of the compliance table: a documentation gap is not a severity. */
export function findingSeverityCell(f: { engine: string; direction: string; severity?: string | null }): string {
  return isDocumentationGap(f) ? "Documentation gap" : cap(f.severity);
}
const chunk = <T>(xs: T[], n: number) => {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out.length ? out : [[]];
};
const table = (headers: string[], rows: string[][]): RcmBlock[] => [
  { kind: "columns", cells: headers },
  ...rows.map((cells) => ({ kind: "row", cells })),
];

/** Tier 2 bucket rows for the print copy: the same fields the web scorecards show. */
export function tier2BucketRows(p: ReportPayload): string[][] {
  return (p.scorecards ?? []).map((s) => [
    s.name,
    formatPct(s.same_fee_pct),
    formatPct(s.documentation_gap_pct),
    usdCents(s.documentation_gap_at_risk_usd ?? 0),
    formatPct(s.not_priced_pct),
  ]);
}
const na = (what = NA): RcmBlock => ({
  kind: "callout",
  value: what,
  detail: "The files uploaded for this audit do not include the data this section needs.",
  tone: "info",
});
const ran = (p: ReportPayload, engine: string) =>
  p.checks?.find((c) => c.engine === engine)?.status === "done";

/**
 * One criteria row for an engine outside the rule list. Shows the figures present in the payload; it is
 * "Not in this audit's scope" only when neither the engine ran, nor produced findings, nor left any figure.
 */
export function criteriaRow(p: ReportPayload, e: string): string[] {
  const label = ENGINE_LABEL[e] ?? e;
  const source = "Uploaded data and configured rules";
  const msg = p.checks?.find((c) => c.engine === e)?.message ?? "";
  const findings = (p.findings ?? []).filter((f) => f.engine === e).length;
  if (e === "chart_review") {
    const sampled = p.tier2?.encounters_sampled ?? 0;
    if (ran(p, e) || sampled > 0 || findings > 0)
      return [label, source, msg || `${sampled} sampled encounters reviewed, ${findings} chart review findings`, "Complete"];
    return [label, source, msg, "Not enough data"];
  }
  if (e === "denials") {
    const dr = p.data_reviewed;
    const lines = (p.denials?.by_payer ?? []).reduce((n, r) => n + (Number(r.denied_lines) || 0), 0);
    if (dr && dr.denied_claims != null)
      return [label, source, `${dr.denied_claims} denied claims in the period (${dr.fully_denied} fully, ${dr.partially_denied} partially denied)`, "Complete"];
    if (lines > 0) return [label, source, `${lines} denied lines in the period`, "Complete"];
    if (ran(p, e) || findings > 0) return [label, source, msg || "No denied claims found in the period", "Complete"];
    return [label, source, msg || NA, "Not in this audit's scope"];
  }
  return [label, source, msg, ran(p, e) ? "Complete" : "Not enough data"];
}
const isRisk = (f: Finding) =>
  f.severity === "high" || f.severity === "critical" || Number(f.dollar_impact) > 0;
const real = (p: ReportPayload) => (p.findings ?? []).filter((f) => f.direction !== "info");

type Rule = {
  rule: string;
  source: string;
  engine: string;
  cats?: (c: string) => boolean;
  metric?: (p: ReportPayload) => string | null;
};
const RULES: Rule[] = [
  {
    rule: "NCCI PTP edits",
    source: "CMS NCCI procedure-to-procedure edits",
    engine: "ncci",
    cats: (c) => !/mue/i.test(c),
    metric: (p) =>
      p.bundling?.ptp_pairs_without_modifier != null
        ? `${num(p.bundling.ptp_pairs_without_modifier)} code pairs billed without a modifier`
        : null,
  },
  {
    rule: "Medically Unlikely Edits (MUE)",
    source: "CMS NCCI MUE tables",
    engine: "ncci",
    cats: (c) => /mue/i.test(c),
    metric: (p) =>
      p.bundling?.mue_encounters != null
        ? `${num(p.bundling.mue_encounters)} encounters over the unit limit`
        : null,
  },
  {
    rule: "Fee schedule / payment accuracy",
    source: "Payer contracts and CMS MPFS",
    engine: "underpayment",
    metric: (p) =>
      p.underpayments?.lines
        ? `${num(p.underpayments.lines)} lines paid below the expected rate (${money(p.underpayments.period_usd)})`
        : null,
  },
  {
    rule: "Global surgical period",
    source: "CMS global surgery rules (MPFS global days)",
    engine: "modifiers",
    cats: (c) => /global/i.test(c),
    metric: (p) =>
      p.coding?.global_period_lines != null
        ? `${num(p.coding.global_period_lines)} lines billed inside a global period`
        : null,
  },
  {
    rule: "E/M level distribution",
    source: "CMS E/M utilization by specialty",
    engine: "em_distribution",
  },
  {
    rule: "ICD-10 / LCD coverage",
    source: "CMS ICD-10-CM and Local Coverage Determinations",
    engine: "icd10",
  },
  {
    rule: "Timely filing",
    source: "Payer filing limits (CARC 29)",
    engine: "denials",
    cats: (c) => /timely/i.test(c),
    metric: (p) =>
      p.denials?.timely_filing_lines != null
        ? `${num(p.denials.timely_filing_lines)} lines denied for timely filing`
        : null,
  },
  {
    rule: "OIG / SAM exclusion",
    source: "OIG LEIE and SAM.gov",
    engine: "exclusion",
    metric: (p) => p.compliance?.exclusion?.message ?? null,
  },
  { rule: "NPI / PECOS enrollment", source: "NPPES and CMS PECOS", engine: "enrollment" },
  { rule: "Claim hygiene", source: "Clearinghouse and payer front-end edits", engine: "hygiene" },
  { rule: "Specialty rules", source: "Specialty coding guidance", engine: "specialty" },
];

function emUnassessedReason(p: ReportPayload): string | null {
  const em = p.coding?.em ?? [];
  if (!em.length || em.some((e) => e.status === "assessed" || e.benchmark_top2_pct !== null)) return null;
  return em.some((e) => e.status === "no_benchmark")
    ? "No CMS peer benchmark for this specialty"
    : "Not enough E/M visits to compare against CMS peers";
}

export function guidelineRows(p: ReportPayload): string[][] {
  return RULES.map((r) => {
    const pending = r.engine === "exclusion" ? pendingExclusionCount(p) : 0;
    if (pending > 0) return [r.rule, r.source, `${pending} possible matches under review`, "Under review"];
    const fs = groupReportFindings(real(p).filter((f) => f.engine === r.engine && (!r.cats || r.cats(f.category))), p.no_payer_response);
    // Findings come first: an engine that produced findings is reported on them, whatever its job status.
    if (!fs.length && !ran(p, r.engine)) {
      const msg = p.checks?.find((c) => c.engine === r.engine)?.message;
      return [r.rule, r.source, msg || NA, "Not in this audit's scope"];
    }
    if (r.engine === "em_distribution" && !fs.length) {
      const reason = emUnassessedReason(p);
      if (reason) return [r.rule, r.source, reason, "Not enough data"];
    }
    const verdict = !fs.length ? "OK" : fs.some(isRisk) ? "Issues" : "Watch";
    const shows = r.metric?.(p) ?? null;
    const text = fs.length
      ? `${fs.length} finding${fs.length > 1 ? "s" : ""}: ${fs
          .slice(0, 2)
          .map((f) => f.title)
          .join("; ")}`
      : "No issues found";
    return [r.rule, r.source, shows && fs.length ? `${shows}. ${text}` : (shows ?? text), verdict];
  });
}

export function buildRcmReport(
  p: ReportPayload,
  appendix: RcmAppendix = { denials: [], underpayments: [] },
): RcmAuditReport {
  p = safeReport(p);
  if (!p.plan_locked && p.appendix_snapshot) appendix = p.appendix_snapshot;
  const tier2 = p.meta.tier === 2;
  const documentation = tier2 ? documentationCover(p) : null;
  const headline = money(reportHeadline(p));
  const score = practiceScore(p);
  const k = (key: string) => p.kpis?.find((x) => x.key === key);
  const kv = (key: string, unit = "") => {
    const x = k(key);
    return x && x.value !== null ? `${x.value}${unit}` : "-";
  };
  const findings = real(p);
  const top = groupReportFindings(findings, p.no_payer_response);
  const period = `${p.meta.period_start} – ${p.meta.period_end}`;
  const reportDate = (p.meta.generated_at ?? "").slice(0, 10);
  type P = { nav: string; eyebrow: string; title: string; blocks: RcmBlock[] };
  const pages: P[] = [];
  const add = (nav: string, eyebrow: string, title: string, blocks: RcmBlock[]) =>
    pages.push({ nav, eyebrow, title, blocks });

  // 1. Cover
  add(
    "Cover",
    tier2 ? "DOCUMENTATION AUDIT REPORT" : "PRACTICE AUDIT REPORT",
    tier2 ? "Documentation Audit" : "Revenue Cycle & A/R Audit",
    [
      ...reportCoverStats(p).map(({ label, value }): RcmBlock => ({
            kind: "stat",
            value,
            detail: label,
          })),
      {
        kind: "info",
        items: [
          { label: "PRACTICE", text: p.meta.practice },
          { label: "SPECIALTY", text: p.meta.specialty || "Not stated" },
          { label: "DATA PERIOD", text: period },
          { label: "REPORT DATE", text: reportDate },
          ...(documentation
            ? [
                { label: "SCOPE", text: documentation.scope },
                { label: "STANDARD APPLIED", text: documentation.standard },
              ]
            : []),
        ],
      },
      ...(p.meta.data_warning
        ? [
            {
              kind: "callout",
              value: "Data note",
              detail: p.meta.data_warning,
              tone: "flag",
            } as RcmBlock,
          ]
        : []),
    ],
  );

  const reviewed = dataReviewed(p);
  const overview = p.overview_v1;
  if (!tier2 && overview) {
    add("Overview", "AUDIT SUMMARY", "Audit summary", [
      { kind: "stat", value: num(reviewed.claims), detail: "Unique claims reviewed", tone: "navy" },
      { kind: "stat", value: reviewed.billed === null ? NA : usdCents(reviewed.billed), detail: "Billed", tone: "blue" },
      { kind: "stat", value: reviewed.paid === null ? NA : usdCents(reviewed.paid), detail: "Insurance paid", tone: "green" },
      { kind: "stat", value: score.total === null ? NA : `${score.total} / 100`, detail: `Overall practice score · ${score.grade}`, tone: "rust" },
      { kind: "text", value: `Audit period **${overview.period_start} – ${overview.period_end}** · ${num(reviewed.lines)} service lines · full submitted claim population · saved as of ${overview.as_of}.` },
      { kind: "text", value: `Estimated opportunity **${usdCents(p.headline.usd)}** · underpayments **${usdCents(overview.underpayments.amount_usd)}**${overview.adjustments.writeoff_usd > 0 ? ` · ${overview.adjustments.writeoff_label} **${usdCents(overview.adjustments.writeoff_usd)}**` : ""}.` },
      { kind: "heading", value: "Top findings" },
      ...(overview.recommended_fixes.length
        ? table(["#", "Finding", "Impact", "Recommendation"], overview.recommended_fixes.slice(0, 5).map((fix, index) => [
            String(index + 1), reportWording(fix.title), `${fix.dollar_impact > 0 ? `${fix.engine === "denials" ? "Estimate " : ""}${usdCents(fix.dollar_impact)}` : "Review"}${fixClaimCount(fix, overview) !== null ? ` · ${num(fixClaimCount(fix, overview) ?? 0)} claims flagged` : ""}`, reportWording(fix.fix_recommendation),
          ]))
        : [na("No recommended fixes were saved with this audit.")]),
      { kind: "callout", value: `Deadline risk: ${num(overview.deadlines.within_7d.claims)} claims / ${usdCents(overview.deadlines.within_7d.amount_usd)} within 7 days`, detail: `${num(overview.deadlines.within_30d.claims)} claims / ${usdCents(overview.deadlines.within_30d.amount_usd)} within 30 days of ${overview.deadlines.as_of}.`, tone: "flag" },
      { kind: "callout", value: `Missing payments: ${num(overview.missing_payments.claims)} claims / ${usdCents(overview.missing_payments.amount_usd)} billed`, detail: `${num(overview.missing_payments.no_response.claims)} no-response + ${num(overview.missing_payments.denied_open.claims)} denied-open + ${num(overview.missing_payments.rejected_open.claims)} rejected-open. Billed dollars are not a recovery guarantee.`, tone: "info" },
    ]);
    add("Revenue cycle KPIs", "REVENUE CYCLE KPIS", "Claim quality and financial health", [
      { kind: "heading", value: "Claim quality" },
      ...table(["Metric", "Result", "Saved detail"], [
        ["Clean claim rate", pct(overview.clean_claim.rate_pct), `${num(overview.clean_claim.claims)} / ${num(overview.clean_claim.denominator)} claims · ${usdCents(overview.clean_claim.billed_usd)} billed · one submission, no rejection/denied line, has 835 and no insurance balance`],
        ["Rejection rate", pct(overview.rejection.rate_pct), `${num(overview.rejection.claims)} claims · ${usdCents(overview.rejection.billed_usd)} billed · ${num(overview.rejection.open_claims)} open`],
        ["Denial rate", pct(overview.denial.rate_pct), `${num(overview.denial.claims)} / ${num(overview.denial.denominator)} claims with 835 · ${num(overview.denial.lines)} denied lines · ${usdCents(overview.denial.amount_usd)}`],
      ]),
      { kind: "heading", value: "Financial health" },
      ...table(["Metric", "Result", "Saved detail"], [
        ["PC ratio (payment to charge)", pct(overview.pc_ratio.rate_pct), `${usdCents(overview.pc_ratio.collected_usd)} collected ÷ ${usdCents(overview.pc_ratio.billed_usd)} billed · insurance ${usdCents(overview.pc_ratio.ins_paid_usd)} + patient paid ${usdCents(overview.pc_ratio.patient_paid_usd)}`],
        ["Days in A/R (DAR)", `${num(overview.days_in_ar.days)} days`, `${usdCents(overview.days_in_ar.total_ar_usd)} A/R ÷ gross charges in the last 90 days · as of ${overview.days_in_ar.as_of ?? NA}`],
        ["Adjustments", usdCents(overview.adjustments.total_usd), overview.adjustments.writeoff_usd > 0 ? `CO-45 ${usdCents(overview.adjustments.co45_usd)} + ${overview.adjustments.writeoff_label} ${usdCents(overview.adjustments.writeoff_usd)}` : `CO-45 ${usdCents(overview.adjustments.co45_usd)}`],
      ]),
    ]);
    add("Recovery and losses", "RECOVERY WORK · COMPLIANCE AND LOSSES", "Recovery work and compliance losses", [
      ...table(["Metric", "Result", "Saved detail"], [
        ["Missing / unposted payments", usdCents(overview.missing_payments.amount_usd), `${num(overview.missing_payments.claims)} claims · billed dollars`],
        ["Underpayments", usdCents(overview.underpayments.amount_usd), `${num(overview.underpayments.lines)} service lines across ${num(overview.underpayments.claims)} claims`],
        ["Coding review", num(overview.coding_review.lines), `${usdCents(overview.coding_review.amount_usd)} · CO-4 ${num(overview.coding_review.co4_lines)} · CO-11 ${num(overview.coding_review.co11_lines)} · CO-97 ${num(overview.coding_review.co97_lines)}`],
        ["Claims not recoverable", usdCents(overview.not_recoverable.amount_usd), `${num(overview.not_recoverable.claims)} claims · line-level CARC 18/29/96/204 or posted write-offs`],
        ["Coverable revenue (CARC 27)", usdCents(overview.not_coverable.amount_usd), `${num(overview.not_coverable.claims)} claims · separate from not recoverable`],
      ]),
    ]);
    add("A/R and denial trends", "A/R AND DENIAL TRENDS", "A/R and denial trends", [
      { kind: "stat", value: usdCents(overview.days_in_ar.total_ar_usd), detail: `Total A/R as of ${overview.days_in_ar.as_of ?? NA}`, tone: "navy" },
      { kind: "stat", value: usdCents(overview.days_in_ar.patient_ar_usd), detail: "Open patient A/R", tone: "blue" },
      { kind: "heading", value: "A/R aging" },
      ...(p.revenue_cycle.ar_buckets.length
        ? table(["A/R bucket", "Amount"], p.revenue_cycle.ar_buckets.map((bucket) => [bucket.bucket, usdCents(bucket.balance)]))
        : [na("No A/R aging buckets were saved with this report.")]),
      { kind: "heading", value: "Denials by root cause" },
      ...(overview.denials_by_root_cause.length
        ? table(["Denial category", "Claims", "Lines", "Denied"], overview.denials_by_root_cause.map((row) => [denialCategoryLabel(row.category), num(row.claims), num(row.lines), usdCents(row.amount_usd)]))
        : [na("No denied lines were recorded.")]),
    ]);
    add("Denials by payer", "PAYER FOLLOW-UP", "Denials and underpayments by payer", overview.by_payer.length
      ? table(["Payer", "Denied claims", "Denied lines", "Denied", "Underpaid"], overview.by_payer.map((row) => [reportWording(row.payer_name), num(row.denied_claims), num(row.denied_lines), usdCents(row.denied_usd), usdCents(row.underpaid_usd)]))
      : [na("No payer denial or underpayment rows were recorded.")]);
    add("Recommended fixes", "REVIEWER QUEUE", "Recommended fixes and appeals tracker", [
      { kind: "text", value: "Ranked by the saved audit's impact and priority. Nothing is sent or changed without reviewer action." },
      ...(overview.recommended_fixes.length
        ? table(["Finding", "Severity", "Impact", "Recommended fix"], overview.recommended_fixes.map((fix) => [reportWording(fix.title), cap(fix.severity), usdCents(fix.dollar_impact), reportWording(fix.fix_recommendation)]))
        : [na("No recommended fixes were saved with this audit.")]),
      { kind: "heading", value: "Appeals tracker" },
      ...table(["Total", "Draft", "Sent", "Won", "Closed", "Recovered"], [[num(overview.appeals_tracker.total), num(overview.appeals_tracker.draft), num(overview.appeals_tracker.sent), num(overview.appeals_tracker.won), num(overview.appeals_tracker.closed), usdCents(overview.appeals_tracker.recovered_usd)]]),
    ]);
    add("Audit record", "AUDIT RECORD", "Saved report attestation", [
      { kind: "info", items: [{ label: "PREPARED BY", text: "RevControl automated audit" }, { label: "REPORT DATE", text: reportDate }, { label: "AUDIT AS OF", text: overview.as_of }] },
      { kind: "callout", value: "Saved report disclaimer", detail: reportWording(p.disclaimer), tone: "info" },
      { kind: "text", value: "Sources recorded in this report: submitted claims, available 835 remittances, rejection and A/R inputs, configured references and rule-based findings. Claim drill-downs retain masked identifiers and require authorized access." },
    ]);
  }
  add("Data reviewed", "DATA REVIEWED", "Published audit inputs", table(["Measure", "Recorded value"], [
    ["Unique claims", num(reviewed.claims)], ["Service lines", num(reviewed.lines)],
    ["Billed", reviewed.billed === null ? NA : usdCents(reviewed.billed)],
    ["Insurance paid", reviewed.paid === null ? NA : usdCents(reviewed.paid)],
    ["Denied claims (full and partial)", num(reviewed.denied_claims)],
    ["Fully / partially denied", `${num(reviewed.fully_denied)} / ${num(reviewed.partially_denied)}`],
    ["Rejected claims", num(reviewed.rejections)], ["A/R as of", reviewed.ar_as_of ?? NA],
  ]));

  // 2. Bottom line
  const biggest = top.find((f) => Number(f.dollar_impact) > 0) ?? top[0];
  const clean = RULES.filter(
    (r) =>
      ran(p, r.engine) &&
      !(r.engine === "exclusion" && pendingExclusionCount(p) > 0) &&
      !(r.engine === "em_distribution" && emUnassessedReason(p) !== null) &&
      !findings.some((f) => f.engine === r.engine && (!r.cats || r.cats(f.category))),
  );
  if (!tier2)
    add(
      "Bottom line",
      "THE BOTTOM LINE",
      "What this audit found",
      biggest
        ? [
            { kind: "heading", value: "The biggest problem" },
            {
              kind: "text",
              value: `**${biggest.title}**${Number(biggest.dollar_impact) > 0 ? ` (${biggest.engine === "denials" ? "Estimate " : ""}${money(biggest.dollar_impact)})` : ""}. ${biggest.detail ?? ""}`,
            },
            { kind: "heading", value: "If nothing changes in 90 days" },
            {
              kind: "text",
              value: `The causes behind the **Estimate ${headline}** opportunity keep repeating on new claims.${p.denials?.recoverable_usd ? ` Recoverable denials (Estimate ${money(p.denials.recoverable_usd)}) move closer to their appeal deadlines; recovery is not guaranteed.` : ""}`,
            },
            { kind: "heading", value: "The good news" },
            {
              kind: "text",
              value: clean.length
                ? `${clean.length} of ${RULES.length} guideline checks found no issues: ${clean.map((r) => r.rule).join(", ")}.`
                : "Every issue in this report has a clear owner and a fix in the action plan.",
            },
          ]
        : [na()],
    );

  // 3. Scorecard
  if (!tier2)
    add(
      "Scorecard",
      "PRACTICE SCORECARD",
      "How the practice scores today",
      score.total === null
        ? [na()]
        : [
            {
              kind: "score",
              value: `${score.total}`,
              detail: "out of 100",
              extra: [
                score.grade,
                `Today: ${score.total} / 100 · 90-day target: ${score.target90} / 100 · 6-month target: ${score.target180}+ / 100.`,
                "Each area is scored 0–10 from the audit results.",
              ],
            },
            ...score.categories.map((c): RcmBlock =>
              c.score === null
                ? { kind: "bullet", value: `**${c.label}:** ${NA} (${c.evidence})` }
                : { kind: "scoreRow", value: c.label, detail: c.evidence, score: c.score },
            ),
          ],
    );

  // 4. Benchmarks
  const bm = benchmarks(p);
  if (!tier2)
    add(
      "Benchmarks",
      "BENCHMARKS",
      "How you compare",
      bm.length
        ? table(
            ["Metric", "Practice", "Benchmark", "Gap", "Status"],
            bm.map((r) => [r.metric, r.practice, r.benchmark, r.gap, STATUS_LABEL[r.status]]),
          )
        : [na()],
    );

  // 5. Team gaps
  const gaps = teamGaps(p);
  if (!tier2)
    add(
      "Team gaps",
      "WHERE THE PROCESS BREAKS",
      "Gaps by team",
      gaps.length
        ? [{ kind: "text" as const, value: "Owner totals include unrecoverable items; opportunity total excludes them" }, ...gaps.map((g) => ({
            kind: "team",
            value: g.label,
            detail: g.headline,
            extra: [
              g.evidence.join(" · ") +
                (g.usd > 0 ? ` · Estimate ${money(g.usd)}` : ""),
            ],
          }))]
        : [na()],
    );

  // 6. Executive summary
  const nar = p.narrative;
  add(
    "Summary",
    "EXECUTIVE SUMMARY",
    "Executive summary",
    [
      ...reportSummary(p).map((t): RcmBlock => ({ kind: "text", value: t })),
      ...(!tier2 && nar?.next_steps?.length
        ? [
            { kind: "heading", value: "Next steps" } as RcmBlock,
            ...nar.next_steps.map((t): RcmBlock => ({ kind: "bullet", value: t })),
          ]
        : []),
    ],
  );

  // 7. A/R snapshot (Tier 1) or provider scorecards (Tier 2)
  if (tier2) {
    const t = p.tier2;
    add("Providers", "PROVIDER SCORECARDS", "Coding accuracy by provider", [
      ...(t
        ? ([
            {
              kind: "stat",
              value: num(t.encounters_sampled),
              detail: "Encounters sampled",
              tone: "navy",
            },
            {
              kind: "stat",
              value: pct(t.accuracy_pct),
              detail: documentation?.stats[1]?.label ?? "Overall coding accuracy",
              tone: "blue",
            },
            {
              kind: "stat",
              value: usdCents(t.undercoding?.sample_usd),
              detail: "Undercoding in the sample",
              tone: "rust",
            },
            ...(t?.documentation_gap
              ? ([
                  {
                    kind: "stat",
                    value: usdCents(t.documentation_gap.at_risk_sample_usd),
                    detail: "Documentation gap at risk in the sample (not counted as over or under)",
                    tone: "rust",
                  },
                ] as RcmBlock[])
              : []),
          ] as RcmBlock[])
        : []),
      ...(p.scorecards?.length
        ? table(
            ["Provider", "Encounters", "Accuracy", "Overcode", "Undercode", "Band"],
            p.scorecards.map((s) => [
              s.name,
              num(s.encounters_reviewed),
              pct(s.accuracy_pct),
              pct(s.overcode_pct),
              pct(s.undercode_pct),
              s.band ?? "-",
            ]),
          )
        : [na()]),
      ...(p.scorecards?.some((s) => s.documentation_gap_pct != null)
        ? [
            { kind: "heading", value: "Documentation and pricing" } as RcmBlock,
            ...table(
              ["Provider", "Same fee (no fee impact)", "Documentation gap", "Gap at risk (est.)", "Not priced (fee missing)"],
              tier2BucketRows(p),
            ),
          ]
        : []),
    ]);
  } else {
    const rc = p.revenue_cycle;
    const total = rc?.total_ar ?? null;
    const { buckets, payers: byPayer } = arSnapshot(p);
    add(
      "A/R snapshot",
      "A/R SNAPSHOT",
      "Accounts receivable today",
      total !== null
        ? [
            {
              kind: "stat",
              value: usdCents(total),
              detail: `Total A/R${rc.ar_as_of ? ` as of ${rc.ar_as_of}` : ""}`,
              tone: "navy",
            },
            {
              kind: "stat",
              value: kv("ar_over_90", "%"),
              detail: "of A/R over 90 days",
              tone: "rust",
            },
            {
              kind: "stat",
              value: kv("net_collection_rate", "%"),
              detail: "Net collection rate",
              tone: "blue",
            },
            {
              kind: "arBar",
              items: buckets
                .map((b) => {
                  const v = Math.round((Number(b.balance) / total) * 1000) / 10;
                  return { label: `${b.bucket}: ${usdCents(b.balance)}`, text: `${v}%`, value: v };
                }),
            },
            ...(byPayer.size
              ? table(
                  ["Payer", "Balance ($)", "120+ days ($)"],
                  [...byPayer]
                    .sort((a, b) => b[1].bal - a[1].bal)
                    .slice(0, 12)
                    .map(([n, e]) => [reportWording(n), usdCents(e.bal), usdCents(e.old)]),
                )
              : []),
          ]
        : [na()],
    );
  }

  // 8. Compliance
  if (!tier2 && p.supplemental_audit) {
    const s = p.supplemental_audit, r = s.rejections, a = s.patient_ar;
    add("Rejections", "SUBMISSION QUALITY", "Rejections before adjudication", r.status === "no_data" ? [na()] : [
      {kind:"stat",value:pct(r.rejection_rate_pct),detail:`${r.rejected_claims} rejected / ${r.submitted_claims} submitted claims`},
      {kind:"stat",value:r.average_days_to_fix === null ? "Not recorded" : num(r.average_days_to_fix),detail:"Average days to fix"},
      {kind:"text",value:`${r.open} still open; ${r.rejected_claims - r.open} fixed; ${r.open_over_48h} open over 48 hours; ${r.fixed_over_48h} fixed after 48 hours. ${r.timing_unknown} timing records unavailable. Date-only exports use calendar-day precision.`},
      {kind:"text",value:`${r.denominator} ${r.rejected_transactions} rejected 999 transactions are separate from the claim rate.`},
      ...table(["Rejection code","Reason category","Claims"],r.top_reasons.map(t=>[t.code,t.reason,num(t.claims)])),
    ]);
    add("Patient A/R", "PATIENT BALANCES", "Patient accounts receivable", a.status === "no_data" ? [na()] : [
      {kind:"stat",value:usdCents(a.total),detail:`Patient A/R as of ${a.as_of}`},
      {kind:"stat",value:pct(a.over_90_pct),detail:"Over 90 days"},
      {kind:"stat",value:pct(a.over_120_pct),detail:"Over 120 days"},
      ...table(["Aging bucket","Patient balance"],a.buckets.map(b=>[b.bucket,usdCents(b.balance)])),
      {kind:"heading",value:"Top patient balances (identities withheld)"},
      ...table(["Rank","Balance","Over 90 days","Over 120 days"],a.top_balances.map(b=>[num(b.rank),usdCents(b.balance),usdCents(b.over_90),usdCents(b.over_120)])),
    ]);
    add("Adjustments", "PAYMENT ADJUSTMENTS", "Adjustments in payment data", s.adjustments.status === "ok"
      ? [{ kind: "stat", value: num(s.adjustments.records), detail: "Remittance records with adjustments; not a write-off assessment" }]
      : [na()]);
  }
  if (!tier2 && p.no_payer_response) {
    const response = p.no_payer_response;
    add("No payer response", "PAYER FOLLOW-UP", "No payer response", [
      { kind: "stat", value: num(response.claims), detail: `Overdue claims without an 835 as of ${response.as_of}` },
      { kind: "stat", value: usdCents(response.billed), detail: "Billed amount; not added to the opportunity" },
      { kind: "text", value: `${response.rejected_open} rejected-open claims are shown separately and excluded from no-response totals.` },
      ...table(["Payer", "Claims", "Billed", "Follow-up days"], response.by_payer.map(r => [reportWording(r.payer), num(r.claims), usdCents(r.billed), num(r.follow_up_days)])),
    ]);
  }
  add("Audit criteria", "AUDIT CRITERIA", "What was checked", [
    ...table(["Criterion","Source","Recorded assessment","Status"], [
      ...guidelineRows(p),
      ...["ar","denials","workflow","chart_review"].filter(e=>e!=="chart_review" || tier2).map(e=>criteriaRow(p, e)),
      ...[["Patient A/R",p.supplemental_audit?.patient_ar.status],["Rejections (999 / 277CA / reports)",p.supplemental_audit?.rejections.status],["Adjustments in payment data",p.supplemental_audit?.adjustments.status]].map(([label,status])=>[label??"","Uploaded data","",status==="ok"?"Complete":"Not enough data"]),
    ]),
  ]);

  // 8. Compliance
  const ex = p.compliance?.exclusion,
    en = p.compliance?.enrollment;
  const comp: RcmBlock[] = [];
  const compF = groupReportFindings(findings, p.no_payer_response).filter(
    (f) =>
      !f.locked && (f.direction === "compliance" ||
      f.direction === "overcode" ||
      ["exclusion", "enrollment"].includes(f.engine)),
  );
  // One table for every compliance risk: fixed widths, detail under the issue, header repeats only after a page break.
  // Saved findings carry no claim counts; a Claims column appears only when a row has a saved count (never estimated).
  const complianceCounts: (number | null)[] = compF.map(() => null);
  const showClaims = complianceCounts.some((c) => c !== null);
  const complianceHeaders = ["Issue", "Severity", "Provider", ...(showClaims ? ["Claims"] : []), "Amount at risk", "Next step"];
  const complianceWidths = showClaims ? [0.28, 0.1, 0.14, 0.11, 0.12, 0.25] : [0.32, 0.11, 0.16, 0.14, 0.27];
  const complianceBlocks: RcmBlock[] = compF.length
    ? [
        { kind: "columns", cells: complianceHeaders, widths: complianceWidths },
        ...compF.map((f, i): RcmBlock => {
          const cells = [
            reportWording(f.title),
            findingSeverityCell(f),
            f.provider ? reportWording(f.provider) : "—",
            ...(showClaims ? [complianceCounts[i] === null ? "—" : num(complianceCounts[i] as number)] : []),
            Number(f.dollar_impact) > 0 ? usdCents(f.dollar_impact) : "—",
            reportWording(f.fix ?? ""),
          ];
          return {
            kind: "row",
            cells,
            details: cells.map((_, j) => (j === 0 && f.detail ? reportWording(f.detail) : null)),
          };
        }),
      ]
    : [];
  comp.push(
    { kind: "heading", value: "Exclusion screening (OIG / SAM)" },
    {
      kind: "text",
      value: !ran(p, "exclusion")
        ? ex?.message || p.checks?.find((c) => c.engine === "exclusion")?.message || NA
        : ex?.message ||
          (ex?.people?.length
            ? `${ex.people.length} people screened; ${ex.people.filter((x) => x.result !== "clear").length} need review.`
            : NA),
    },
  );
  comp.push({ kind: "heading", value: "Enrollment (NPPES / PECOS)" });
  const enIssues = (en?.providers ?? []).filter((x) => x.issues?.length);
  if (en?.providers?.length)
    comp.push(
      ...(enIssues.length
        ? enIssues.map((x): RcmBlock => ({
            kind: "bullet",
            value: `**${x.provider}:** ${x.issues.join("; ")}`,
          }))
        : [
            {
              kind: "text",
              value: `${en.providers.length} providers checked; no enrollment issues found.`,
            } as RcmBlock,
          ]),
    );
  else comp.push({ kind: "text", value: en?.note || NA });
  if (!tier2) {
    if (complianceBlocks.length) add("Compliance", "COMPLIANCE", "Compliance risks", complianceBlocks);
    add("Compliance", "COMPLIANCE", "Exclusion screening and enrollment", comp);
  }

  // 9. Findings (top 10, 5 per page)
  const t10 = top.slice(0, 10);
  (tier2 ? [t10] : chunk(t10, 5)).forEach((part, i, all) =>
    add(
      "Findings",
      "DETAILED FINDINGS",
      `Top findings${all.length > 1 ? ` (${i + 1}/${all.length})` : ""}`,
      part.length
        ? part.map((f, j): RcmBlock => ({
            kind: "finding",
            number: String(i * 5 + j + 1),
            value: tier2 ? documentationTitle(f.title) : f.title,
            detail: `**${findingHead(f)}** · ${ENGINE_LABEL[f.engine] ?? f.engine}${f.provider ? ` · ${f.provider}` : ""}. ${f.detail ?? ""}${f.fix ? ` **Fix:** ${f.fix}` : ""}`,
          }))
        : [na()],
    ),
  );

  // 11. Recovery and action plan
  if (tier2) {
    const t = p.tier2;
    if (t)
      add("Estimate", "DOCUMENTATION ESTIMATE", "Sample and annual projection", [
        {
          kind: "text",
          value: `The **${money(t.undercoding?.annual_estimate_usd)}** illustrative annual projection is based on **${usdCents(t.undercoding?.sample_usd)}** in missed coding in the sample. The sample amount is not added to the projection.`,
        },
      ]);
    const actions = Object.entries(timedPlan(p)).flatMap(([timing, items]) =>
      items.map((item): RcmBlock => ({
        kind: "recommendation",
        value: item.title,
        detail: documentationTitle(item.detail),
        timing,
      })),
    ).map((item, i) => ({ ...item, number: String(i + 1) }));
    if (actions.length)
      add("Recommendations", "RECOMMENDATIONS", "Documentation next steps", actions);
    if (p.disclaimer)
      add("Disclaimer", "DISCLAIMER", "About this audit", [{ kind: "text", value: p.disclaimer }]);
  } else {
    const rec = recoveryOutlook(p),
      plan = timedPlan(p);
    add("Action plan", "RECOVERY AND ACTION PLAN", "What can be recovered and when", [
      ...(rec.length
        ? table(
            ["Bucket", "Estimate ($)", "Likelihood", "Basis"],
            rec.map((r) => [
              BUCKET_LABEL[r.bucket] ?? r.bucket,
              money(r.usd),
              r.likelihood,
              r.basis,
            ]),
          )
        : [na()]),
      ...Object.entries(plan)
        .filter(([, a]) => a.length)
        .map(([when, a]): RcmBlock => ({
          kind: "action",
          value: when,
          extra: a.map((x) => x.title),
        })),
    ]);

    // 12. Recommendations by role
    const roles = roleActions(p);
    add(
      "Recommendations",
      "RECOMMENDATIONS",
      "Who needs to do what",
      (Object.keys(roles) as Role[]).flatMap((r) => [
        { kind: "heading", value: ROLE_LABEL[r] } as RcmBlock,
        ...roles[r].slice(0, 4).map((a, i): RcmBlock => ({
          kind: "recommendation",
          number: String(i + 1),
          value: a.title,
          detail: a.detail,
          timing: a.timing,
        })),
      ]),
    );

    // 13. Approach + contact
    add("Our approach", "OUR APPROACH", "How we work with you", [
      {
        kind: "approach",
        value: "1. Review",
        detail: "We walk through this report with your team and agree on the first two weeks.",
      },
      {
        kind: "approach",
        value: "2. Recover",
        detail:
          "We work the recoverable denials and underpayments in the appendix, oldest deadline first.",
      },
      {
        kind: "approach",
        value: "3. Prevent",
        detail:
          "We fix the front-end, coding and charge-entry gaps so the same denials stop repeating.",
      },
      {
        kind: "approach",
        value: "4. Re-measure",
        detail: "A 90-day re-audit shows what changed against these same numbers.",
      },
      {
        kind: "cta",
        value: "Next step: a 30-minute review of these findings",
        detail: "We will walk through the claim-level appendix with you.",
        extra: ["", SUPPORT_EMAIL, "ucontrolbilling.com"],
      },
      { kind: "callout", value: "Disclaimer", detail: p.disclaimer || "", tone: "info" },
    ]);

    // 14-15. Appendices
    const den = [...appendix.denials].sort((a, b) =>
      String(a.appeal_deadline ?? "9999").localeCompare(String(b.appeal_deadline ?? "9999")),
    );
    chunk(den, 22).forEach((part, i, all) =>
      add(
        "Appendix",
        "APPENDIX",
        `A. Recoverable denials, by appeal deadline${all.length > 1 ? ` (${i + 1}/${all.length})` : ""}`,
        part.length
          ? table(
              [
                "Account / claim",
                "DOS",
                "CPT",
                "Payer",
                "Billed ($)",
                "Denial reason",
                "Appeal by",
                "Recommended action",
              ],
              part.map((r) => {
                const rec = recommendDenialAction({
                  carc: r.carc,
                  category: r.denial_category,
                  appeal_deadline: r.appeal_deadline,
                  modifiers: r.modifiers,
                });
                return [
                  r.claim_number ?? "-",
                  r.dos ?? "-",
                  [r.cpt, r.modifiers].filter(Boolean).join("-") || "-",
                  reportWording(r.payer ?? "-"),
                  money(r.billed),
                  denialReasonLabel(r.denial_category),
                  r.appeal_deadline ?? "-",
                  `${rec.action} — ${rec.reason}`,
                ];
              }),
            )
          : [na()],
      ),
    );
    const und = [...appendix.underpayments]
      .sort((a, b) => Number(b.variance ?? 0) - Number(a.variance ?? 0))
      .slice(0, 25);
    chunk(und, 25).forEach((part, i, all) =>
      add(
        "Appendix",
        "APPENDIX",
        `B. Top 25 underpayments, by variance${all.length > 1 ? ` (${i + 1}/${all.length})` : ""}`,
        part.length
          ? [
              {
                kind: "text",
                value:
                  "Top 25 by variance. The full list is available in the underpayment CSV download.",
              },
              ...table(
                [
                  "Account / claim",
                  "DOS",
                  "CPT",
                  "Payer",
                  "Paid ($)",
                  "Actual allowed ($)",
                  "Expected allowed ($)",
                  "Variance ($)",
                ],
                part.map((r) => [
                  r.claim_number ?? "-",
                  r.dos ?? "-",
                  [r.cpt, r.modifiers].filter(Boolean).join("-") || "-",
                  reportWording(r.payer ?? "-"),
                  underpaymentMoney(r.paid),
                  underpaymentMoney(r.allowed),
                  underpaymentMoney(r.expected),
                  underpaymentMoney(r.variance),
                ]),
              ),
              { kind: "text", value: UNDERPAYMENT_NOTE },
            ]
          : [p.underpayments.lines === 0 && p.underpayments.period_usd === 0
            ? { kind: "text", value: "No underpayments found" }
            : na()],
      ),
    );
  }

  const short =
    p.meta.practice
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .replace(/[^A-Za-z]/g, "")
      .toUpperCase()
      .slice(0, 5) || "RCM";
  return {
    template: "rcm_ar_audit",
    practiceName: p.meta.practice,
    practiceShort: short,
    brandName: p.meta.specialty || "Practice",
    specialtyLine: [p.meta.specialty, period].filter(Boolean).join(" · "),
    headerBrand: "REVCONTROL",
    tagline: "Revenue Cycle Management",
    reportDate,
    footer: "Confidential · ucontrolbilling.com",
    reportTitle: tier2 ? "Documentation audit report" : "Revenue Cycle & A/R Audit",
    banner: "",
    pdfName: `${reportPrintTitle(p.meta.practice, reportDate)}.pdf`,
    pages: pages.map((pg, i) => ({ number: i + 1, ...pg,
      ...(p.plan_locked && ["Data reviewed", "Summary", "A/R snapshot", "Rejections", "Patient A/R", "Adjustments", "No payer response", "Appendix"].includes(pg.nav)
        ? { blocks: [{ kind: "callout" as const, value: "Included in paid plans", detail: "", tone: "info" as const }] }
        : {}),
    })),
  };
}
