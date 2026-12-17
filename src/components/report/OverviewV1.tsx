import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import type { Finding, ReportPayload } from "@/types";
import type { OverviewV1 as OverviewSnapshot } from "@/lib/overview-v1";
import { denialCategoryLabel, fixClaimCount, metricPath } from "@/lib/overview-v1";
import { Link } from "@/lib/router-compat";
import { Button, SeverityBadge } from "@/components/ui";
import { date, num, pct, usdCents } from "@/lib/format";
import { practiceScore } from "@/lib/insights";
import { dataReviewed } from "@/lib/report-data-reviewed";
import { reportWording } from "@/lib/report-wording";
import "./OverviewV1.css";

function Panel({ id, title, subtitle, children }: { id?: string; title: string; subtitle?: string; children: ReactNode }) {
  return <section id={id} className="overview-panel">
    <div className="overview-panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>
    {children}
  </section>;
}

function MetricValue({ reportId, metric, label, children }: { reportId?: string; metric?: string; label: string; children: ReactNode }) {
  if (!reportId || !metric) return <span className="overview-metric-value">{children}</span>;
  return <Link className="overview-metric-value" to={metricPath(reportId, metric)} aria-label={`${label}: view claims behind this number`}>{children}</Link>;
}

function Kpi({ label, value, detail, reportId, metric }: { label: string; value: ReactNode; detail: ReactNode; reportId?: string; metric?: string }) {
  return <div className="overview-kpi">
    <div><div className="overview-kpi-label">{label}</div><div className="overview-kpi-detail">{detail}</div></div>
    <MetricValue reportId={reportId} metric={metric} label={label}>{value}</MetricValue>
  </div>;
}

function KpiGroup({ title, children }: { title: string; children: ReactNode }) {
  return <section className="overview-kpi-group"><h3>{title}</h3>{children}</section>;
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="overview-empty">{children}</div>;
}

/** Saved Overview v1: presentation only; every figure comes from the immutable report payload. */
export function OverviewV1({ p, reportId, onAction, readOnly = false }: {
  p: ReportPayload;
  reportId?: string;
  onAction?: (finding: Finding) => void;
  readOnly?: boolean;
}) {
  const ov = p.overview_v1 as OverviewSnapshot;
  const reviewed = dataReviewed(p);
  const score = practiceScore(p);
  const rootCauses = Array.isArray(ov.denials_by_root_cause) ? ov.denials_by_root_cause : [];
  const byPayer = Array.isArray(ov.by_payer) ? ov.by_payer : [];
  const fixes = Array.isArray(ov.recommended_fixes) ? ov.recommended_fixes : [];
  const buckets = Array.isArray(p.revenue_cycle?.ar_buckets) ? p.revenue_cycle.ar_buckets : [];
  const patientAr = p.supplemental_audit?.patient_ar;
  const maxRootLines = Math.max(1, ...rootCauses.map((row) => row.lines));
  const appeal = ov.appeals_tracker;
  const findingById = new Map(p.findings.map((finding) => [finding.id, finding]));

  return <div className="overview-v1">
    <Panel id="audit-summary" title="Audit summary" subtitle={`${date(ov.period_start)} – ${date(ov.period_end)} · Saved audit results as of ${date(ov.as_of)}`}>
      <div className="overview-summary-grid">
        <div className="overview-summary-box"><h3>Scope and method</h3><dl>
          <div><dt>Audit period</dt><dd>{date(ov.period_start)} – {date(ov.period_end)}</dd></div>
          <div><dt>Claims reviewed</dt><dd>{num(reviewed.claims)}</dd></div>
          <div><dt>Service lines</dt><dd>{num(reviewed.lines)}</dd></div>
          <div><dt>Method</dt><dd>Full submitted claim population</dd></div>
          <div><dt>Audit type</dt><dd>Tier 1 revenue-cycle screening</dd></div>
        </dl></div>
        <div className="overview-summary-box"><h3>Overall practice score</h3><div className="overview-score"><strong>{score.total ?? "—"}</strong><span>/ 100 · {score.grade}</span></div><p className="overview-subtitle">Rule-based score from the saved report. It is not a coding-accuracy percentage.</p></div>
        <div className="overview-summary-box"><h3>Financial impact of findings</h3><dl>
          <div><dt>Estimated opportunity</dt><dd>{usdCents(p.headline.usd)}</dd></div>
          <div><dt>Underpayments found</dt><dd>{usdCents(ov.underpayments.amount_usd)}</dd></div>
          <div><dt>Recoverable denials</dt><dd>{p.denials?.recoverable_usd === null || p.denials?.recoverable_usd === undefined ? "Not available" : usdCents(p.denials.recoverable_usd)}</dd></div>
          {ov.adjustments.writeoff_usd > 0 && <div><dt>A/R reconciliation</dt><dd>{usdCents(ov.adjustments.writeoff_usd)}</dd></div>}
        </dl></div>
      </div>
      <h3 className="mb-3 mt-6">Top findings</h3>
      {fixes.length ? <div className="overview-table-wrap"><table className="overview-table"><thead><tr><th>#</th><th>Finding</th><th>Impact</th><th>Recommendation</th></tr></thead><tbody>
        {fixes.slice(0, 5).map((fix, index) => <tr key={fix.id}><td>{index + 1}</td><td><strong>{reportWording(fix.title)}</strong></td><td className="overview-number">{fix.dollar_impact > 0 ? `${fix.engine === "denials" ? "Estimate " : ""}${usdCents(fix.dollar_impact)}` : "Review"}{fixClaimCount(fix, ov) !== null && <div className="mt-1 text-xs text-slate-500">{num(fixClaimCount(fix, ov) ?? 0)} claims flagged</div>}</td><td>{reportWording(fix.fix_recommendation)}</td></tr>)}
      </tbody></table></div> : <Empty>No recommended fixes were saved with this audit.</Empty>}
    </Panel>

    <div className="overview-insights" aria-label="Priority insights">
      <article className="overview-insight is-primary"><h3>Deadline risk</h3><strong>{num(ov.deadlines.within_7d.claims)} claims ({usdCents(ov.deadlines.within_7d.amount_usd)}) due within 7 days</strong><p>{num(ov.deadlines.within_30d.claims)} claims / {usdCents(ov.deadlines.within_30d.amount_usd)} due within 30 days of {date(ov.deadlines.as_of)}.</p>{reportId && <Link className="overview-text-link" to={metricPath(reportId, ov.deadlines.within_30d.metric_key)}>Work these first <ArrowUpRight className="inline h-3.5 w-3.5" /></Link>}</article>
      <article className="overview-insight"><h3>Missing payments</h3><strong>{num(ov.missing_payments.claims)} claims · {usdCents(ov.missing_payments.amount_usd)} billed</strong><p>{num(ov.missing_payments.no_response.claims)} no-response + {num(ov.missing_payments.denied_open.claims)} denied-open + {num(ov.missing_payments.rejected_open.claims)} rejected-open.</p>{reportId && <Link className="overview-text-link" to={metricPath(reportId, ov.missing_payments.metric_key)}>Review claims <ArrowUpRight className="inline h-3.5 w-3.5" /></Link>}</article>
      <article className="overview-insight"><h3>Underpayments</h3><strong>{num(ov.underpayments.lines)} service lines · {usdCents(ov.underpayments.amount_usd)}</strong><p>Across {num(ov.underpayments.claims)} claims paid below the recorded expected amount.</p>{reportId && <Link className="overview-text-link" to={metricPath(reportId, ov.underpayments.metric_key)}>Review variances <ArrowUpRight className="inline h-3.5 w-3.5" /></Link>}</article>
    </div>

    <section aria-labelledby="overview-kpis"><div className="mb-3 flex items-end justify-between gap-3"><h2 id="overview-kpis">Revenue cycle KPIs</h2><p className="overview-subtitle">Select a linked number to see its saved claim list.</p></div>
      <div className="overview-kpi-grid">
        <KpiGroup title="Claim quality">
          <Kpi label="Clean claim rate" metric={ov.clean_claim.metric_key} reportId={reportId} value={pct(ov.clean_claim.rate_pct)} detail={<>{num(ov.clean_claim.claims)} / {num(ov.clean_claim.denominator)} claims · {usdCents(ov.clean_claim.billed_usd)} billed. Exactly one submission, no rejection or denied line, an 835 response, and no insurance balance.</>} />
          <Kpi label="Rejection rate" metric={ov.rejection.metric_key} reportId={reportId} value={pct(ov.rejection.rate_pct, 2)} detail={<>{num(ov.rejection.claims)} claims · {usdCents(ov.rejection.billed_usd)} billed · {num(ov.rejection.open_claims)} still open.</>} />
          <Kpi label="Denial rate" metric={ov.denial.metric_key} reportId={reportId} value={pct(ov.denial.rate_pct)} detail={<>{num(ov.denial.claims)} / {num(ov.denial.denominator)} claims with an 835 · {num(ov.denial.lines)} denied lines · {usdCents(ov.denial.amount_usd)}.</>} />
        </KpiGroup>
        <KpiGroup title="Financial health">
          <Kpi label="PC ratio (payment to charge)" value={pct(ov.pc_ratio.rate_pct)} detail={<>{usdCents(ov.pc_ratio.collected_usd)} collected ÷ {usdCents(ov.pc_ratio.billed_usd)} billed. Insurance {usdCents(ov.pc_ratio.ins_paid_usd)} + patient paid {usdCents(ov.pc_ratio.patient_paid_usd)}.</>} />
          <Kpi label="Days in A/R (DAR)" value={`${num(ov.days_in_ar.days)} days`} detail={<>{usdCents(ov.days_in_ar.total_ar_usd)} total A/R ÷ gross charges in the last 90 days, as of {date(ov.days_in_ar.as_of)}.</>} />
          <Kpi label="Adjustments" metric={ov.adjustments.co45_metric_key} reportId={reportId} value={usdCents(ov.adjustments.total_usd)} detail={ov.adjustments.writeoff_usd > 0 ? <>CO-45 contractual {usdCents(ov.adjustments.co45_usd)} + {ov.adjustments.writeoff_label} {usdCents(ov.adjustments.writeoff_usd)}. Linked claims show the CO-45 portion only.</> : <>CO-45 contractual {usdCents(ov.adjustments.co45_usd)}. Linked claims show the CO-45 portion.</>} />
        </KpiGroup>
        <KpiGroup title="Recovery work">
          <Kpi label="Missing / unposted payments" metric={ov.missing_payments.metric_key} reportId={reportId} value={usdCents(ov.missing_payments.amount_usd)} detail={<>{num(ov.missing_payments.claims)} claims · billed dollars, not a recovery guarantee.</>} />
          <Kpi label="Underpayments" metric={ov.underpayments.metric_key} reportId={reportId} value={usdCents(ov.underpayments.amount_usd)} detail={<>{num(ov.underpayments.lines)} service lines across {num(ov.underpayments.claims)} claims.</>} />
          <Kpi label="Appeal deadlines within 30 days" metric={ov.deadlines.within_30d.metric_key} reportId={reportId} value={num(ov.deadlines.within_30d.claims)} detail={<>{usdCents(ov.deadlines.within_30d.amount_usd)} denied · counted from the audit as-of date.</>} />
        </KpiGroup>
        <KpiGroup title="Compliance and losses">
          <Kpi label="Coding review" metric={ov.coding_review.metric_key} reportId={reportId} value={num(ov.coding_review.lines)} detail={<>{usdCents(ov.coding_review.amount_usd)} denied · CO-4 {num(ov.coding_review.co4_lines)}, CO-11 {num(ov.coding_review.co11_lines)}, CO-97 {num(ov.coding_review.co97_lines)} lines.</>} />
          <Kpi label="Claims not recoverable" metric={ov.not_recoverable.metric_key} reportId={reportId} value={usdCents(ov.not_recoverable.amount_usd)} detail={<>{num(ov.not_recoverable.claims)} claims · CARC 18/29/96/204 or posted write-offs, line-level amount.</>} />
          <Kpi label="Coverable revenue (CARC 27)" metric={ov.not_coverable.metric_key} reportId={reportId} value={usdCents(ov.not_coverable.amount_usd)} detail={<>{num(ov.not_coverable.claims)} claims · coverage-ended lines, separate from not recoverable.</>} />
        </KpiGroup>
      </div>
    </section>

    <div className="overview-two-col">
      <Panel id="insurance-ar" title="Total A/R" subtitle={`Uploaded aging as of ${date(ov.days_in_ar.as_of)}; patient balances are also shown separately.`}>
        {buckets.length ? <div className="overview-table-wrap"><table className="overview-table"><thead><tr><th>A/R bucket</th><th>Amount</th></tr></thead><tbody>{buckets.map((bucket) => <tr key={bucket.bucket}><td>{bucket.bucket}</td><td className="overview-number">{usdCents(bucket.balance)}</td></tr>)}</tbody></table></div> : <Empty>No A/R aging buckets were saved with this report.</Empty>}
        <div className="overview-total"><span>Total A/R</span><span>{usdCents(ov.days_in_ar.total_ar_usd)}</span></div>
      </Panel>
      <Panel id="denial-trends" title="Denial trends" subtitle={`${num(ov.denial.lines)} denied service lines · line-level categories`}>
        {rootCauses.length ? <div className="overview-bar-list">{rootCauses.map((row) => <div key={row.metric_key}><div className="overview-bar-head"><span>{denialCategoryLabel(row.category)}</span>{reportId ? <Link className="overview-text-link" to={metricPath(reportId, row.metric_key)}>{num(row.lines)} · {pct(row.lines * 100 / ov.denial.lines)}</Link> : <span>{num(row.lines)}</span>}</div><div className="overview-bar-track" aria-hidden="true"><span className="overview-bar-fill" style={{ width: `${Math.max(1, row.lines * 100 / maxRootLines)}%` }} /></div><p className="overview-subtitle">{num(row.claims)} claims · {usdCents(row.amount_usd)} denied</p></div>)}</div> : <Empty>No denied lines were recorded.</Empty>}
      </Panel>
    </div>

    <div className="overview-two-col">
      <Panel id="patient-ar" title="Patient A/R" subtitle="Credit balances are excluded from these balances.">
        {patientAr && patientAr.status !== "no_data" ? <><p className="mb-3 text-sm text-ink-muted">As of {date(patientAr.as_of)} · over 90 days {pct(patientAr.over_90_pct)} · over 120 days {pct(patientAr.over_120_pct)}</p><div className="overview-table-wrap"><table className="overview-table"><thead><tr><th>A/R bucket</th><th>Amount</th></tr></thead><tbody>{patientAr.buckets.map((bucket) => <tr key={bucket.bucket}><td>{bucket.bucket}</td><td className="overview-number">{usdCents(bucket.balance)}</td></tr>)}</tbody></table></div><div className="overview-total"><span>Total patient A/R</span><span>{usdCents(patientAr.total)}</span></div></> : <Empty>No patient-balance aging data was supplied.</Empty>}
      </Panel>
      <Panel id="denials-payer" title="Denials & underpayments by payer" subtitle="Denied lines and underpayment variance from this saved audit.">
        {byPayer.length ? <div className="overview-table-wrap"><table className="overview-table"><thead><tr><th>Payer</th><th>Denied claims</th><th>Denied</th><th>Underpaid</th></tr></thead><tbody>{byPayer.map((row) => <tr key={row.metric_key}><td className="overview-payer">{reportWording(row.payer_name)}</td><td className="overview-number">{reportId ? <Link className="overview-text-link" to={metricPath(reportId, row.metric_key)}>{num(row.denied_claims)}</Link> : num(row.denied_claims)}</td><td className="overview-number">{usdCents(row.denied_usd)}</td><td className="overview-number">{usdCents(row.underpaid_usd)}</td></tr>)}</tbody></table></div> : <Empty>No payer denial or underpayment rows were recorded.</Empty>}
      </Panel>
    </div>

    <Panel id="recommended-fixes" title="Recommended fixes · reviewer queue" subtitle="Ranked by the saved audit's impact and priority. Nothing is sent or changed without your review.">
      {fixes.length ? <div className="overview-fix-list">{fixes.map((fix) => {
        const finding = findingById.get(fix.id);
        return <article className="overview-fix" key={fix.id}><div><strong>{reportWording(fix.title)}</strong><p>{fix.category.replaceAll("_", " ")}</p></div><p>{reportWording(fix.fix_recommendation)}</p><div className="overview-fix-meta"><SeverityBadge severity={fix.severity} />{fix.dollar_impact > 0 && <strong>{usdCents(fix.dollar_impact)}</strong>}{!readOnly && onAction && finding && <Button variant="ghost" className="!min-h-8 !px-2 !py-1" onClick={() => onAction(finding)}>Track</Button>}</div></article>;
      })}</div> : <Empty>No recommended fixes were saved with this audit.</Empty>}
    </Panel>

    <Panel id="appeals-tracker" title="Appeals and recovery tracker" subtitle="Recorded appeal outcomes; recovered dollars require payment evidence.">
      <div className="overview-status-grid">{[["Draft", appeal.draft], ["Sent", appeal.sent], ["Won", appeal.won], ["Closed", appeal.closed]].map(([label, value]) => <div className="overview-status" key={label}><strong>{num(value)}</strong><span>{label}</span></div>)}</div>
      <p className="mt-4 text-sm text-ink-muted">{num(appeal.total)} total appeals · {num(appeal.pending)} pending · {num(appeal.lost)} lost · {usdCents(appeal.recovered_usd)} recovered with evidence.</p>
    </Panel>

    <Panel id="coding-audit" title="Coding audit · NCCI / MUE and provider screening" subtitle="These are screening patterns, not coding-error conclusions without documentation review.">
      <div className="overview-status-grid">{[["CO-4 · modifier", ov.coding_review.co4_lines], ["CO-11 · diagnosis / coding", ov.coding_review.co11_lines], ["CO-97 · bundling", ov.coding_review.co97_lines], ["MUE encounters", p.bundling?.mue_encounters ?? 0]].map(([label, value]) => <div className="overview-status" key={label}><strong>{num(value)}</strong><span>{label}</span></div>)}</div>
      {p.scorecards.length ? <div className="overview-table-wrap mt-5"><table className="overview-table"><thead><tr><th>Provider</th><th>Dollars at risk</th><th>Missed dollars</th><th>Top screening issues</th></tr></thead><tbody>{p.scorecards.map((provider) => <tr key={provider.provider_id}><td>{provider.name}</td><td className="overview-number">{usdCents(provider.dollars_at_risk)}</td><td className="overview-number">{usdCents(provider.dollars_missed)}</td><td className="overview-number">{num(provider.top_issues.length)}</td></tr>)}</tbody></table></div> : <Empty>Provider screening detail is not available in this saved report.</Empty>}
    </Panel>

    <Panel id="compliance-controls" title="Documentation and process controls" subtitle="Only controls supported by this audit's saved inputs are reported.">
      <div className="overview-summary-grid">
        <div className="overview-summary-box"><h3>Documentation review</h3><p className="mt-3 text-sm text-ink-muted">Unsigned, late, cloned or time-based notes require the separate documentation audit. No chart-note metric is inferred from claims.</p></div>
        <div className="overview-summary-box"><h3>Adjustment controls</h3><dl><div><dt>CO-45 contractual</dt><dd>{usdCents(ov.adjustments.co45_usd)}</dd></div>{ov.adjustments.writeoff_usd > 0 && <div><dt>{ov.adjustments.writeoff_label}</dt><dd>{usdCents(ov.adjustments.writeoff_usd)}</dd></div>}<div><dt>Adjustment records</dt><dd>{p.supplemental_audit?.adjustments.status === "ok" ? num(p.supplemental_audit.adjustments.records) : "Not available"}</dd></div></dl></div>
        <div className="overview-summary-box"><h3>Enrollment and workflow</h3><dl><div><dt>Providers screened</dt><dd>{num(p.compliance?.enrollment.providers.length)}</dd></div><div><dt>Providers with issues</dt><dd>{num(p.compliance?.enrollment.providers.filter((provider) => provider.issues.length > 0).length)}</dd></div><div><dt>Front-end workflow score</dt><dd>{p.workflow?.score === undefined ? "Not available" : `${num(p.workflow.score)} / 100`}</dd></div></dl></div>
      </div>
    </Panel>

    <Panel id="audit-signoff" title="Audit record" subtitle="This saved Overview is frozen with its published report version.">
      <dl className="overview-signoff"><div><dt>Prepared by</dt><dd>RevControl automated audit</dd></div><div><dt>Report date</dt><dd>{date(p.meta.generated_at)}</dd></div><div><dt>Audit as-of date</dt><dd>{date(ov.as_of)}</dd></div></dl>
      <p className="overview-note">{reportWording(p.disclaimer)}</p>
      <p className="mt-3 text-xs text-ink-muted">Sources recorded in this report: submitted claims, available 835 remittances, rejection and A/R inputs, configured references and rule-based findings. Claim drill-downs retain masked identifiers and require authorized access.</p>
    </Panel>
  </div>;
}
