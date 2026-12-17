export type OverviewMetric = {
  metric_key: string;
  claims: number;
  amount_usd?: number;
  billed_usd?: number;
};

export type OverviewV1 = {
  version: 1;
  as_of: string;
  period_start: string;
  period_end: string;
  span_days: number;
  totals: {
    claims: number;
    billed_usd: number;
    adjudicated_claims: number;
    adjudicated_billed_usd: number;
  };
  clean_claim: {
    metric_key: "clean_claims";
    rate_pct: number;
    claims: number;
    denominator: number;
    billed_usd: number;
  };
  rejection: {
    metric_key: "rejected_claims";
    open_metric_key: "rejected_open";
    rate_pct: number;
    claims: number;
    denominator: number;
    billed_usd: number;
    open_claims: number;
    open_billed_usd: number;
  };
  denial: {
    metric_key: "denied_claims";
    lines_metric_key: "denied_lines";
    rate_pct: number;
    claims: number;
    denominator: number;
    lines: number;
    amount_usd: number;
  };
  pc_ratio: {
    rate_pct: number;
    collected_usd: number;
    billed_usd: number;
    ins_paid_usd: number;
    patient_resp_usd: number;
    open_patient_ar_usd: number;
    patient_paid_usd: number;
  };
  days_in_ar: {
    days: number;
    total_ar_usd: number;
    ins_ar_usd: number;
    patient_ar_usd: number;
    as_of: string | null;
    span_days: number;
  };
  adjustments: {
    co45_metric_key: "adjustments_co45";
    total_usd: number;
    co45_usd: number;
    co45_claims: number;
    writeoff_usd: number;
    writeoff_source: string;
    writeoff_label: string;
  };
  underpayments: {
    metric_key: "underpayments";
    lines: number;
    claims: number;
    amount_usd: number;
  };
  not_recoverable: OverviewMetric & { amount_usd: number };
  not_coverable: OverviewMetric & { amount_usd: number };
  missing_payments: OverviewMetric & {
    amount_usd: number;
    no_response: OverviewMetric & { amount_usd: number };
    denied_open: OverviewMetric & { amount_usd: number };
    rejected_open: OverviewMetric & { amount_usd: number };
  };
  coding_review: {
    metric_key: "coding_review";
    lines: number;
    amount_usd: number;
    co4_lines: number;
    co4_amount_usd: number;
    co11_lines: number;
    co11_amount_usd: number;
    co97_lines: number;
    co97_amount_usd: number;
  };
  deadlines: {
    as_of: string;
    within_7d: OverviewMetric & { amount_usd: number };
    within_30d: OverviewMetric & { amount_usd: number };
  };
  denials_by_root_cause: {
    category: string;
    metric_key: string;
    lines: number;
    claims: number;
    amount_usd: number;
  }[];
  by_payer: {
    payer_id: string | null;
    payer_name: string;
    metric_key: string;
    denied_claims: number;
    denied_lines: number;
    denied_usd: number;
    underpaid_lines: number;
    underpaid_usd: number;
  }[];
  recommended_fixes: {
    id: string;
    engine: string;
    category: string;
    severity: "low" | "medium" | "high" | "critical";
    title: string;
    fix_recommendation: string;
    dollar_impact: number;
    priority_score: number | null;
  }[];
  appeals_tracker: {
    total: number;
    draft: number;
    sent: number;
    pending: number;
    won: number;
    lost: number;
    closed: number;
    recovered_usd: number;
  };
};

export type MetricClaim = {
  total_count: number;
  claim_id: string;
  claim_line_id: string | null;
  claim_number: string | null;
  dos: string | null;
  payer_id: string | null;
  payer_name: string;
  provider_id: string | null;
  provider_name: string;
  cpt: string | null;
  billed: number;
  expected: number | null;
  paid: number;
  balance: number;
  amount: number;
  status: string;
  denial_code: string | null;
  patient_masked: string | null;
};

const METRIC_LABELS: Record<string, string> = {
  all_claims: "All claims",
  adjudicated_claims: "Claims with an 835 response",
  clean_claims: "Clean claims",
  rejected_claims: "Rejected claims",
  rejected_open: "Rejected-open claims",
  denied_claims: "Denied claims",
  denied_lines: "Denied service lines",
  adjustments_co45: "CO-45 contractual adjustments",
  underpayments: "Underpayments",
  not_recoverable: "Claims not recoverable",
  not_coverable: "Coverable revenue (CARC 27)",
  missing_payments: "Missing payments",
  missing_no_response: "No payer response",
  missing_denied_open: "Denied-open claims",
  coding_review: "Coding review",
  coding_co4: "CO-4 coding review",
  coding_co11: "CO-11 coding review",
  coding_co97: "CO-97 coding review",
  deadlines_7d: "Appeal deadlines within 7 days",
  deadlines_30d: "Appeal deadlines within 30 days",
};

const CATEGORY_LABELS: Record<string, string> = {
  missing_info: "Missing information",
  eligibility: "Eligibility / coverage",
  coding_bundling: "Coding / modifier / bundling",
  non_covered: "Non-covered",
  medical_necessity: "Medical necessity",
  credentialing: "Credentialing / enrollment",
  cob: "COB / other coverage",
  prior_auth: "Prior authorization",
  duplicate: "Duplicate",
  timely_filing: "Timely filing",
  other: "Other",
};

export function metricLabel(key: string): string {
  if (METRIC_LABELS[key]) return METRIC_LABELS[key];
  if (key.startsWith("denial_cat:")) {
    const category = key.slice("denial_cat:".length);
    return `${CATEGORY_LABELS[category] ?? category.replaceAll("_", " ")} denials`;
  }
  if (key.startsWith("denial_payer:")) return "Denials by payer";
  return "Claims behind this number";
}

export function denialCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category.replaceAll("_", " ");
}

/** Only the opaque report ID and saved metric key enter the URL; never claim or patient data. */
/**
 * Claim count for a top finding, only when a saved figure matches it exactly.
 * Underpayments: the saved distinct-claim count, used only when a single underpayment finding exists.
 * Denials: the saved claim count for one root-cause row with the same category.
 * Anything else returns null so the UI shows no count (never an estimate).
 */
export function fixClaimCount(
  fix: OverviewV1["recommended_fixes"][number],
  ov: OverviewV1,
): number | null {
  if (fix.engine === "underpayment") {
    const same = ov.recommended_fixes.filter((f) => f.engine === "underpayment");
    return same.length === 1 ? ov.underpayments.claims : null;
  }
  if (fix.engine === "denials") {
    const rows = ov.denials_by_root_cause.filter((r) => r.category === fix.category);
    return rows.length === 1 ? rows[0].claims : null;
  }
  return null;
}

export function metricPath(reportId: string, metricKey: string): string {
  return `/app/reports/${encodeURIComponent(reportId)}/metrics/${encodeURIComponent(metricKey)}`;
}

/** CSV intentionally uses only the server-masked identifiers returned by the authorized RPC. */
export function metricClaimCsvRow(row: MetricClaim): Record<string, unknown> {
  return {
    claim_number: row.claim_number ?? "Not available",
    dos: row.dos ?? "",
    payer: row.payer_name,
    provider: row.provider_name,
    cpt: row.cpt ?? "",
    billed: row.billed,
    expected: row.expected,
    paid: row.paid,
    balance: row.balance,
    metric_amount: row.amount,
    status: row.status,
    denial_code: row.denial_code ?? "",
    patient_masked: row.patient_masked ?? "Not available",
  };
}
