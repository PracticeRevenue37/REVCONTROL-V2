/** Shapes returned by the database (see supabase/migrations). */

export type Severity = "low" | "medium" | "high" | "critical";
export type Direction = "overcode" | "undercode" | "lost_revenue" | "compliance" | "info";

export type Finding = {
  locked?: boolean;
  id: string;
  engine: string;
  category: string;
  title: string;
  detail: string | null;
  severity: Severity;
  direction: Direction;
  dollar_impact: number;
  priority: number | null;
  fix: string | null;
  provider: string | null;
  provider_id: string | null;
  status: string;
};

export type Kpi = {
  key: string;
  label: string;
  unit: string;
  value: number | null;
  benchmark: string;
  status: "good" | "fair" | "poor" | "na";
};

export type Scorecard = {
  provider_id: string;
  name: string;
  specialty: string | null;
  em_distribution?:
    | {
        patient_type: string;
        share_pct: Record<string, number>;
        benchmark_pct: Record<string, number> | null;
        share_top2_pct: number;
        benchmark_top2_pct: number | null;
        status: string;
        lines: number;
      }[]
    | Record<string, number>
    | null;
  mod25_rate_pct: number | null;
  unspecified_dx_pct?: number | null;
  top_issues: { title: string; severity: Severity; dollar_impact: number }[];
  dollars_missed: number;
  dollars_at_risk: number;
  education_focus: string | null;
  accuracy_note?: string | null;
  // Tier 2
  encounters_reviewed?: number;
  lines_reviewed?: number;
  accuracy_pct?: number;
  band?: string;
  overcode_pct?: number;
  undercode_pct?: number;
  dollars_missed_sample?: number;
  dollars_at_risk_sample?: number;
  same_fee_pct?: number | null;
  documentation_gap_pct?: number | null;
  not_priced_pct?: number | null;
  documentation_gap_at_risk_usd?: number | null;
};

export type Narrative = {
  /** Build that wrote this narrative (see src/backend/fns/_shared/build-id.server.ts). */
  build?: string | null;
  /** Code version that wrote this narrative (NARRATIVE_CODE in build-id.server.ts). */
  code?: string | null;
  paragraphs: string[];
  next_steps: string[];
  source: "claude" | "template" | "unavailable";
  model: string | null;
  prompt_id?: string | null;
  prompt_version?: number | null;
};

export type ReportPayload = {
  plan_locked?: boolean;
  /** Test-only, immutable Overview snapshot written at report publication (0189/0190). */
  overview_v1?: import("@/lib/overview-v1").OverviewV1;
  appendix_snapshot?: import("@/lib/report-to-rcm").RcmAppendix;
  no_payer_response?: {
    as_of: string; claims: number; billed: number; rejected_open: number;
    by_payer: { payer: string; claims: number; billed: number; follow_up_days: number }[];
  };
  data_reviewed?: {
    claims: number; lines: number; billed: number; paid: number;
    denied_claims: number; fully_denied: number; partially_denied: number;
  };
  supplemental_audit?: import("@/lib/supplemental-audit").SupplementalAudit;
  /** Optional data-quality snapshot (live reports read it from the run; the sample carries it here). */
  data_quality?: import("@/lib/data-quality").DataQuality | null;
  meta: {
    run_id: string;
    tier: 1 | 2;
    practice: string;
    specialty: string | null;
    period_start: string;
    period_end: string;
    generated_at: string;
    data_warning: string | null;
    baseline_run_id: string | null;
    ref_versions: Record<string, string | null> | null;
  };
  headline: {
    usd: number;
    label: string;
    buckets: Record<string, number>;
    compliance: Partial<Record<Severity, number>>;
  };
  kpis: Kpi[];
  revenue_cycle: {
    status: string;
    ar_as_of: string | null;
    total_ar: number | null;
    ar_buckets: { bucket: string; balance: number }[];
    ar_by_payer: { payer: string; bucket: string; balance: number }[];
    collections_trend: { month: string; charges: number; payments: number }[];
  };
  denials: {
    status: string;
    by_payer: {
      payer: string;
      lines: number;
      denied_lines: number;
      denial_rate_lines_pct: number;
      billed_usd: number;
      denied_usd: number;
      denial_rate_dollars_pct: number;
    }[];
    top_reasons: { category: string; lines: number; billed_usd: number; expected_usd: number }[];
    trend: { month: string; denied_lines: number; denied_usd: number }[];
    preventable_share_pct: number | null;
    recoverable_usd: number | null;
    timely_filing_lines: number | null;
  };
  underpayments: {
    lines: number | null;
    period_usd: number | null;
    annualized_usd: number | null;
    calculation_lines?: {
      cpt: string;
      expected: number | null;
      allowed: number | null;
      variance: number | null;
      status: string;
      steps: {
        step: string;
        amount?: number;
        factor?: number;
        rank?: number;
        reference?: unknown;
      }[];
    }[];
    by_payer: { payer: string; lines: number; usd: number }[];
    by_cpt: { payer: string; cpt: string; lines: number; usd: number }[];
    payers_without_contract: string[];
    note: string | null;
  };
  coding: {
    em: {
      provider_id: string;
      provider: string;
      patient_type: string;
      lines: number;
      share_pct: Record<string, number>;
      benchmark_pct: Record<string, number> | null;
      share_top2_pct: number;
      benchmark_top2_pct: number | null;
      status: string;
    }[];
    mod25: {
      provider: string;
      em_with_minor_procedure: number;
      with_25: number;
      mod25_rate_pct: number;
    }[];
    mod25_practice_pct: number | null;
    mod25_threshold_pct: number | null;
    mod59: { provider: string; ptp_pairs: number; with_59_x: number; rate_pct: number }[];
    global_period_lines: number | null;
    note: string | null;
  };
  bundling: {
    status: string;
    ptp_pairs_without_modifier: number | null;
    bundling_avoidable_usd: number | null;
    mue_encounters: number | null;
    findings: { title: string; severity: Severity; dollar_impact: number }[];
  };
  compliance: {
    exclusion: {
      status: string;
      message: string | null;
      leie_version: string | null;
      people: {
        name: string;
        type: string;
        source: string;
        result: string;
        checked_at: string;
        data_version: string;
      }[];
    };
    enrollment: {
      providers: {
        provider: string;
        npi: string | null;
        nppes: string;
        taxonomy: string | null;
        pecos: boolean | null;
        issues: string[];
      }[];
      note: string | null;
    };
  };
  workflow: {
    score?: number;
    band?: string;
    source?: string;
    top_answers?: { question: string; answer: string; points: number }[];
    elig_auth_denied_usd?: number;
    elig_auth_share_pct?: number | null;
    skipped?: string;
  };
  scorecards: Scorecard[];
  action_plan: Finding[];
  findings: Finding[];
  /** Quick Wins: paid plans get full items; the free view keeps titles + count only. */
  quick_wins?: {
    count: number;
    items: {
      finding_id?: string;
      title: string;
      category: string | null;
      engine?: string;
      dollar_impact?: number | null;
      fix?: string | null;
    }[];
  };
  checks: { engine: string; status: string; message: string | null }[];
  disclaimer: string;
  narrative?: Narrative;
  tier2?: {
    encounters_sampled: number;
    notes_unavailable: number;
    lines_reviewed: number;
    accuracy_pct: number;
    sample_seed: number;
    sample_size_per_provider: number;
    undercoding: { sample_usd: number; annual_estimate_usd: number; label: string };
    overcoding: {
      sample_usd: number;
      projected_low_usd: number;
      projected_high_usd: number;
      label: string;
    };
    documentation_gap?: { at_risk_sample_usd: number; label: string };
    not_priced?: { lines: number; label: string };
  };
  comparison?: {
    baseline_period: [string, string];
    reaudit_period: [string, string];
    denial_rate_pct: { baseline: number | null; reaudit: number | null };
    denied_usd_annual: { baseline: number | null; reaudit: number | null };
    providers: {
      provider: string;
      accuracy_pct: Pair;
      overcode_pct: Pair;
      undercode_pct: Pair;
      em_top2_pct: Pair;
      undercoding_annual_usd: Pair;
      dollars_recovered_est: number;
      recurring_issues: number;
    }[];
  };
};
type Pair = { baseline: number | null; reaudit: number | null };

export type AuditRun = {
  id: string;
  org_id: string;
  tier: 1 | 2;
  status: string;
  period_start: string | null;
  period_end: string | null;
  totals: Record<string, unknown> | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  source_run_id: string | null;
  baseline_run_id: string | null;
};

export type FileRow = {
  id: string;
  deleted_at?: string | null;
  original_name: string;
  detected_type: string | null;
  status: string;
  row_count: number | null;
  created_at: string;
  parent_file_id: string | null;
  size_bytes: number | null;
  source?: string;
  error: {
    message?: string;
    code?: string;
    reason?: string;
    rows?: { row: number; reason: string }[];
    error_count?: number;
    missing_fields?: string[];
    source_overlap?: { other: string; chosen: string }[];
    replaced_by_newer?: { file: string; count: number }[];
    headers?: string[];
    recognized_headers?: string[];
    practice_mismatch?: boolean;
    preview?: string[][];
    auto_map?: Record<string, string>;
    templates?: Record<string, { label: string; required: string[]; fields: string[] }>;
    unmatched_providers?: { npi: string; name: string; rows: number }[];
    members?: { name: string; status: string; rows?: number }[];
  } | null;
};
