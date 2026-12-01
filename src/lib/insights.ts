/**
 * Report insights derived from the audit payload, in code (no AI): practice score, benchmark table,
 * where the process breaks (by team), recovery outlook, timed action plan, role recommendations and targets.
 * Every number here comes from the rule engines' results already in the payload.
 */
import type { Finding, Kpi, ReportPayload, Severity } from "@/types";
import { groupReportFindings } from "./report-finding-groups";

export type Status = "critical" | "watch" | "on_target" | "no_data";
export const STATUS_LABEL: Record<Status, string> = {
  critical: "Critical",
  watch: "Watch",
  on_target: "On target",
  no_data: "Data needed",
};

const clamp = (n: number, lo = 0, hi = 10) => Math.max(lo, Math.min(hi, n));
const round1 = (n: number) => Math.round(n * 10) / 10;
const kpi = (p: ReportPayload, key: string): Kpi | undefined => p.kpis?.find((k) => k.key === key);
const val = (k?: Kpi) => (k && k.value !== null && k.value !== undefined ? Number(k.value) : null);

/** Linear score: `good` or better = 10, `bad` or worse = 0 (works for lower-is-better and higher-is-better). */
const linear = (v: number | null, good: number, bad: number) =>
  v === null ? null : clamp((10 * (v - bad)) / (good - bad));
/** Findings score: 10 with no issues, falling with each issue by severity, with diminishing steps (one high = 7, many = near 1). */
const SEV_WEIGHT: Record<Severity, number> = { critical: 4, high: 2.5, medium: 1.25, low: 0.4 };
const findingsScore = (fs: Finding[]) =>
  clamp(10 / (1 + fs.reduce((s, f) => s + (SEV_WEIGHT[f.severity] ?? 0), 0) / 6));

const engineRan = (p: ReportPayload, engines: string[]) =>
  engines.some((e) => p.checks?.find((c) => c.engine === e)?.status === "done");
const byEngine = (p: ReportPayload, engines: string[], cats?: string[]) =>
  (p.findings ?? []).filter(
    (f) =>
      engines.includes(f.engine) && (!cats || cats.includes(f.category)) && f.direction !== "info",
  );

// ---------------------------------------------------------------- practice score
export type ScoreCategory = { key: string; label: string; score: number | null; evidence: string };
export type PracticeScore = {
  total: number | null;
  grade: string;
  band: Status;
  categories: ScoreCategory[];
  target90: number;
  target180: number;
};

export function practiceScore(p: ReportPayload): PracticeScore {
  const ar90 = val(kpi(p, "ar_over_90")),
    dar = val(kpi(p, "days_in_ar")),
    ncr = val(kpi(p, "net_collection_rate")),
    den = val(kpi(p, "denial_rate"));
  const avg = (...xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const list = (fs: Finding[]) =>
    fs.length
      ? `${fs.length} issue${fs.length > 1 ? "s" : ""}: ${fs
          .slice(0, 2)
          .map((f) => f.title)
          .join("; ")}`
      : "No issues found";
  const coding = byEngine(p, ["em_distribution", "modifiers", "ncci", "icd10", "specialty"]);
  const hygiene = byEngine(p, ["hygiene"]);
  const compliance = byEngine(p, ["exclusion", "enrollment"]);
  const under = byEngine(p, ["underpayment"]);
  const codingDisplay = groupReportFindings(coding);
  const hygieneDisplay = groupReportFindings(hygiene, p.no_payer_response);
  const wf = p.workflow?.score;
  const cats: ScoreCategory[] = [
    {
      key: "ar",
      label: "A/R aging and health",
      score: avg(linear(ar90, 12, 45), linear(dar, 30, 75)),
      evidence:
        ar90 === null
          ? "A/R aging not uploaded"
          : `${ar90}% of A/R over 90 days (target under 15%); ${dar ?? "-"} days in A/R`,
    },
    {
      key: "collections",
      label: "Collections",
      score: linear(ncr, 97, 70),
      evidence:
        ncr === null
          ? "Payments not uploaded"
          : `Net collection rate ${ncr}% (target 96% or higher)`,
    },
    {
      key: "denials",
      label: "Denial management",
      score: linear(den, 4, 20),
      evidence:
        den === null
          ? "Remittances not uploaded"
          : `Highest payer denial rate ${den}% (target under 5%)`,
    },
    {
      key: "payments",
      label: "Payment accuracy",
      score: engineRan(p, ["underpayment"]) ? findingsScore(under) : null,
      evidence: engineRan(p, ["underpayment"])
        ? p.underpayments?.lines
          ? `${p.underpayments.lines} lines paid below the expected rate`
          : "Payments match expected rates"
        : "Fee schedules or remittances needed",
    },
    {
      key: "coding",
      label: "Documentation and coding",
      score: engineRan(p, ["em_distribution", "modifiers", "ncci", "icd10"])
        ? findingsScore(coding)
        : null,
      evidence: list(codingDisplay),
    },
    {
      key: "frontend",
      label: "Front end, eligibility and authorization",
      score: wf !== undefined && wf !== null ? clamp(10 - Number(wf) / 10) : null,
      evidence: p.workflow?.elig_auth_share_pct
        ? `${p.workflow.elig_auth_share_pct}% of denied dollars are eligibility or authorization`
        : wf !== undefined
          ? `Workflow risk score ${wf}/100`
          : "Questionnaire not answered",
    },
    {
      key: "charge",
      label: "Charge capture and claim hygiene",
      score: engineRan(p, ["hygiene"]) ? findingsScore(hygiene) : null,
      evidence: list(hygieneDisplay),
    },
    {
      key: "compliance",
      label: "Compliance and enrollment",
      score: engineRan(p, ["exclusion", "enrollment"]) ? findingsScore(compliance) : null,
      evidence: list(compliance),
    },
  ].map((c) => ({ ...c, score: c.score === null ? null : round1(c.score) }));
  const scored = cats.filter((c) => c.score !== null);
  const total = scored.length
    ? Math.round((scored.reduce((s, c) => s + (c.score as number), 0) / (scored.length * 10)) * 100)
    : null;
  const [grade, band]: [string, Status] =
    total === null
      ? ["-", "no_data"]
      : total < 40
        ? ["Critical · Grade F", "critical"]
        : total < 60
          ? ["At risk · Grade D", "critical"]
          : total < 75
            ? ["Fair · Grade C", "watch"]
            : total < 85
              ? ["Stable · Grade B", "watch"]
              : ["Best practice · Grade A", "on_target"];
  const t = total ?? 0;
  return {
    total,
    grade,
    band,
    categories: cats,
    target90: Math.min(85, Math.max(60, t + 25)),
    target180: 85,
  };
}

// ---------------------------------------------------------------- benchmarks
export type BenchmarkRow = {
  metric: string;
  practice: string;
  benchmark: string;
  gap: string;
  status: Status;
};

export function benchmarks(p: ReportPayload): BenchmarkRow[] {
  const st = (k?: Kpi): Status =>
    !k || k.value === null
      ? "no_data"
      : k.status === "poor"
        ? "critical"
        : k.status === "fair"
          ? "watch"
          : "on_target";
  const rows: BenchmarkRow[] = (p.kpis ?? []).map((k) => ({
    metric: k.label,
    practice:
      k.value === null
        ? "Not in files"
        : `${k.value}${k.unit === "%" ? "%" : k.unit === "days" ? " days" : ""}`,
    benchmark: k.benchmark,
    gap: gapText(k),
    status: st(k),
  }));
  const m25 = p.coding?.mod25_practice_pct,
    thr = p.coding?.mod25_threshold_pct;
  if (m25 !== null && m25 !== undefined)
    rows.push({
      metric: "Modifier 25 rate on E/M with a minor procedure",
      practice: `${m25}%`,
      benchmark: thr ? `under ${thr}%` : "specialty norm",
      gap: thr && m25 > thr ? `${round1(m25 - thr)} points over` : "Within range",
      status: thr && m25 > thr * 1.5 ? "critical" : thr && m25 > thr ? "watch" : "on_target",
    });
  if (p.denials?.preventable_share_pct !== null && p.denials?.preventable_share_pct !== undefined)
    rows.push({
      metric: "Share of denials that were preventable",
      practice: `${p.denials.preventable_share_pct}%`,
      benchmark: "under 30%",
      gap:
        p.denials.preventable_share_pct > 30
          ? "Front-end and coding fixes would prevent most"
          : "Within range",
      status:
        p.denials.preventable_share_pct > 50
          ? "critical"
          : p.denials.preventable_share_pct > 30
            ? "watch"
            : "on_target",
    });
  if (p.workflow?.score !== undefined)
    rows.push({
      metric: "Front-end workflow risk score",
      practice: `${p.workflow.score}/100`,
      benchmark: "under 30",
      gap: p.workflow.score > 30 ? "Eligibility and authorization steps missing" : "Within range",
      status: p.workflow.score >= 60 ? "critical" : p.workflow.score > 30 ? "watch" : "on_target",
    });
  return rows;
}
function gapText(k: Kpi) {
  if (k.value === null) return "Upload the related report";
  if (k.status === "good") return "Within range";
  const m = k.benchmark.match(/([\d.]+)/);
  if (!m) return "Outside range";
  const d = round1(Math.abs(Number(k.value) - Number(m[1])));
  return k.unit === "days" ? `${d} days over target` : `${d} points from target`;
}

// ---------------------------------------------------------------- where the process breaks
export type Team = "front" | "charge" | "clinical" | "billing" | "management";
export const TEAM_LABEL: Record<Team, string> = {
  front: "Front desk and intake",
  charge: "Charge entry",
  clinical: "Clinical documentation and coding",
  billing: "Billing and A/R",
  management: "Practice management",
};
const TEAM_HEADLINE: Record<Team, string> = {
  front: "Eligibility, benefits and prior authorization are not verified before the visit.",
  charge: "Charges are entered late, duplicated or without the details payers require.",
  clinical:
    "Codes and modifiers billed do not line up with documentation patterns and payer edits.",
  billing: "Denials and aged balances are worked, but not closed or escalated in time.",
  management: "Enrollment, exclusion screening and payer follow-up have no clear owner.",
};
const CATEGORY_TEAM: Record<string, Team> = {
  eligibility: "front",
  prior_auth: "front",
  hearing_aid_prior_auth: "front",
  benefit_cap: "front",
  risk_score: "front",
  pre_enrollment_visits: "management",
  missing_info: "front",
  charge_lag: "charge",
  charge_lag_spike: "charge",
  duplicate: "charge",
  duplicate_lines: "charge",
  missing_dx: "charge",
  em_high: "clinical",
  em_low: "clinical",
  mod25_rate: "clinical",
  ptp_missing_modifier: "clinical",
  ptp_paid_bundled: "clinical",
  mue: "clinical",
  unspecified_dx: "clinical",
  unspecified_primary_dx: "clinical",
  dx_procedure_mismatch: "clinical",
  medical_necessity: "clinical",
  global_period: "clinical",
  biopsy_primary_codes: "clinical",
  premalignant_destruction: "clinical",
  denial_rate: "billing",
  recoverable: "billing",
  timely_filing: "billing",
  hearing_timely_filing: "billing",
  paid_not_posted: "billing",
  medicare_hearing_aid: "billing",
  gy_no_secondary: "billing",
  unresponded_claims: "billing",
  aged_ar: "billing",
  ar_over_90: "billing",
  days_in_ar: "billing",
  net_collection_rate: "billing",
  underpaid_cpt: "billing",
};
const ENGINE_TEAM: Record<string, Team> = {
  workflow: "front",
  hygiene: "charge",
  em_distribution: "clinical",
  modifiers: "clinical",
  ncci: "clinical",
  icd10: "clinical",
  specialty: "clinical",
  denials: "billing",
  ar: "billing",
  underpayment: "billing",
  exclusion: "management",
  enrollment: "management",
  chart_review: "clinical",
};
export const teamOf = (f: Finding): Team =>
  CATEGORY_TEAM[f.category] ?? ENGINE_TEAM[f.engine] ?? "billing";

export type TeamGap = {
  team: Team;
  label: string;
  headline: string;
  evidence: string[];
  usd: number;
  count: number;
  worst: Severity | null;
};
const SEV_RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 };

export function teamGaps(p: ReportPayload): TeamGap[] {
  const fs = groupReportFindings((p.findings ?? []).filter((f) => f.direction !== "info"), p.no_payer_response);
  return (Object.keys(TEAM_LABEL) as Team[]).map((team) => {
    const mine = fs
      .filter((f) => teamOf(f) === team)
      .sort(
        (a, b) =>
          SEV_RANK[b.severity] - SEV_RANK[a.severity] ||
          Number(b.dollar_impact) - Number(a.dollar_impact),
      );
    return {
      team,
      label: TEAM_LABEL[team],
      headline: mine.length ? TEAM_HEADLINE[team] : "No issues found in the uploaded data.",
      evidence: mine.slice(0, 3).map((f) => f.title),
      usd: mine.reduce((s, f) => s + Number(f.dollar_impact || 0), 0),
      count: mine.length,
      worst: mine[0]?.severity ?? null,
    };
  });
}

// ---------------------------------------------------------------- recovery outlook
export type RecoveryRow = {
  bucket: string;
  usd: number;
  likelihood: "High" | "Medium" | "Needs review" | "Prevent going forward";
  basis: string;
};
const RECOVERY: Record<string, Omit<RecoveryRow, "usd">> = {
  underpayments_usd: {
    bucket: "Underpaid claims",
    likelihood: "High",
    basis: "Paid below the contract or Medicare rate; appeal with the fee schedule",
  },
  recoverable_denials_usd: {
    bucket: "Recoverable denials",
    likelihood: "Medium",
    basis: "Denied lines still inside the appeal or refiling window",
  },
  aged_ar_at_risk_usd: {
    bucket: "Aged A/R at risk",
    likelihood: "Medium",
    basis: "Balances over 120 days; collectibility drops every month",
  },
  bundling_denials_avoidable_usd: {
    bucket: "Bundling denials avoidable",
    likelihood: "Prevent going forward",
    basis: "Correct modifiers and claim edits before billing",
  },
  preventable_future_denials_usd: {
    bucket: "Preventable future denials",
    likelihood: "Prevent going forward",
    basis: "Eligibility, authorization and coding fixes at the front end",
  },
  em_undercoding_usd: {
    bucket: "E/M undercoding",
    likelihood: "Needs review",
    basis: "Screen only; confirm with a documentation audit",
  },
  undercoding_annual_usd: {
    bucket: "Projected annual undercoding",
    likelihood: "Needs review",
    basis: "From the chart sample; illustrative, not statistically valid",
  },
};
export function recoveryOutlook(p: ReportPayload): RecoveryRow[] {
  return Object.entries(p.headline?.buckets ?? {})
    .filter(([, v]) => Number(v) > 0)
    .map(([k, v]) => ({
      ...(RECOVERY[k] ?? { bucket: k, likelihood: "Medium" as const, basis: "" }),
      usd: Number(v),
    }))
    .sort((a, b) => b.usd - a.usd);
}

// ---------------------------------------------------------------- timed action plan + role recommendations
export type Timing = "Week 1" | "30 days" | "60-90 days" | "Ongoing";
export type Action = { title: string; detail: string; timing: Timing; usd: number };
const timingOf = (f: Finding): Timing =>
  f.severity === "critical" || f.severity === "high"
    ? "Week 1"
    : f.severity === "medium"
      ? "30 days"
      : "60-90 days";
const toAction = (f: Finding): Action => ({
  title: f.fix || f.title,
  detail: f.fix ? f.title : (f.detail ?? ""),
  timing: timingOf(f),
  usd: Number(f.dollar_impact || 0),
});

export function timedPlan(p: ReportPayload): Record<Exclude<Timing, "Ongoing">, Action[]> {
  const out: Record<Exclude<Timing, "Ongoing">, Action[]> = {
    "Week 1": [],
    "30 days": [],
    "60-90 days": [],
  };
  const order: Exclude<Timing, "Ongoing">[] = ["Week 1", "30 days", "60-90 days"];
  const seen = new Set<string>();
  const fs = groupReportFindings(
    (p.findings ?? []).filter((f) => f.direction !== "info"),
    p.no_payer_response,
  )
    .sort(
      (a, b) =>
        SEV_RANK[b.severity] - SEV_RANK[a.severity] ||
        Number(b.dollar_impact) - Number(a.dollar_impact),
    );
  for (const f of fs) {
    const a = toAction(f);
    const key = similarKey(a.title);
    if (seen.has(key)) continue;
    seen.add(key);
    // a full column spills into the next one, so the plan stays readable (at most 5 per column)
    let i = order.indexOf(a.timing as Exclude<Timing, "Ongoing">);
    while (i < order.length && out[order[i]].length >= 5) i++;
    if (i < order.length) out[order[i]].push({ ...a, timing: order[i] });
  }
  return out;
}
/** Two actions are the same when their first four words match ("Work denials within 7 days ..."). */
const similarKey = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .split(/\s+/)
    .slice(0, 4)
    .join(" ");

export type Role = "owner" | "manager" | "billing";
export const ROLE_LABEL: Record<Role, string> = {
  owner: "What the practice owner needs to do",
  manager: "What the practice manager needs to do",
  billing: "What the billing team needs to do",
};
const ROLE_TEAMS: Record<Role, Team[]> = {
  owner: ["management"],
  manager: ["front", "charge", "clinical"],
  billing: ["billing"],
};
const ROLE_STANDING: Record<Role, Action[]> = {
  owner: [
    {
      title: "Name one accountable revenue-cycle owner",
      detail: "One person owns the hand-offs between front desk, charge entry and billing.",
      timing: "Week 1",
      usd: 0,
    },
    {
      title: "Approve a written write-off and adjustment policy",
      detail: "Reason code on every write-off; owner sign-off above a set amount.",
      timing: "30 days",
      usd: 0,
    },
    {
      title: "Review this scorecard every month",
      detail: "Hold the team to the targets below, starting from today's score.",
      timing: "Ongoing",
      usd: 0,
    },
  ],
  manager: [
    {
      title: "Verify eligibility, benefits and authorization before every visit",
      detail: "Real-time check the day before; no service without required authorization.",
      timing: "Week 1",
      usd: 0,
    },
    {
      title: "Enter charges within 24 hours of the visit",
      detail: "Reconcile the schedule to billed claims daily.",
      timing: "30 days",
      usd: 0,
    },
    {
      title: "Hold a monthly provider education session",
      detail: "Cover the coding and modifier findings in the provider scorecards.",
      timing: "Ongoing",
      usd: 0,
    },
  ],
  billing: [
    {
      title: "Work denials within 7 days with a root cause",
      detail: "Log every denial by reason and report the top three weekly.",
      timing: "Week 1",
      usd: 0,
    },
    {
      title: "Work the A/R oldest-first inside each filing window",
      detail: "Escalate after two failed attempts; record a reference number on every touch.",
      timing: "30 days",
      usd: 0,
    },
    {
      title: "Report monthly KPIs",
      detail:
        "Denial rate, days in A/R, net collection rate and A/R over 90 days against the benchmarks.",
      timing: "Ongoing",
      usd: 0,
    },
  ],
};
export function roleActions(p: ReportPayload): Record<Role, Action[]> {
  const fs = groupReportFindings(
    (p.findings ?? []).filter((f) => f.direction !== "info" && f.fix),
    p.no_payer_response,
  )
    .sort(
      (a, b) =>
        SEV_RANK[b.severity] - SEV_RANK[a.severity] ||
        Number(b.dollar_impact) - Number(a.dollar_impact),
    );
  const out = {} as Record<Role, Action[]>;
  for (const role of Object.keys(ROLE_TEAMS) as Role[]) {
    const seen = new Set<string>();
    const fromFindings = fs
      .filter((f) => ROLE_TEAMS[role].includes(teamOf(f)))
      .map(toAction)
      .filter((a) =>
        seen.has(similarKey(a.title)) ? false : (seen.add(similarKey(a.title)), true),
      )
      .slice(0, 5);
    const standing = ROLE_STANDING[role].filter((a) => !seen.has(similarKey(a.title)));
    out[role] = [...fromFindings, ...standing].slice(0, 8);
  }
  return out;
}

// ---------------------------------------------------------------- targets
export type TargetRow = { metric: string; today: string; d90: string; m6: string };
export function targets(p: ReportPayload, score: PracticeScore): TargetRow[] {
  const rows: TargetRow[] = [];
  for (const k of p.kpis ?? []) {
    if (k.value === null) continue;
    const m = k.benchmark.match(/([\d.]+)/);
    if (!m) continue;
    const goal = Number(m[1]),
      now = Number(k.value);
    const mid = round1(now + (goal - now) / 2);
    const unit = k.unit === "%" ? "%" : k.unit === "days" ? " days" : "";
    const better = k.status === "good";
    rows.push({
      metric: k.label,
      today: `${now}${unit}`,
      d90: better ? `hold ${now}${unit}` : `${mid}${unit}`,
      m6: k.benchmark,
    });
  }
  if (score.total !== null)
    rows.push({
      metric: "Practice score",
      today: `${score.total}/100`,
      d90: `${score.target90}/100`,
      m6: `${score.target180}+/100`,
    });
  return rows;
}

export const STATUS_TONE: Record<Status, string> = {
  critical: "bg-accent-50 text-accent-700 ring-accent-500/30",
  watch: "bg-amber-50 text-amber-800 ring-amber-500/30",
  on_target: "bg-emerald-50 text-emerald-800 ring-emerald-500/30",
  no_data: "bg-slate-100 text-slate-600 ring-slate-400/30",
};
