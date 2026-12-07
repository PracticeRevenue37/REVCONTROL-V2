import { useState, type ReactNode } from "react";
import type { Finding, ReportPayload } from "@/types";
import { Tabs } from "@/components/ui";
import { Summary } from "./Summary";
import { RevenueCycle } from "./RevenueCycle";
import { Denials } from "./Denials";
import { Underpayments } from "./Underpayments";
import { Coding } from "./Coding";
import { Bundling } from "./Bundling";
import { Compliance } from "./Compliance";
import { Workflow } from "./Workflow";
import { Scorecards } from "./Scorecards";
import { FindingsList } from "./FindingsList";
import { ActionPlan, type ActionDraft } from "./ActionPlan";
import { Tier2Encounters } from "./Tier2Encounters";
import { Comparison } from "./Comparison";
import { Scorecard } from "./Scorecard";
import { TeamGaps } from "./TeamGaps";
import { Recovery } from "./Recovery";
import { Recommendations } from "./Recommendations";
import { Approach } from "./Approach";
import { ENGINE_LABEL } from "@/lib/format";
import { DataQualityBox } from "@/components/quality/DataQuality";
import type { DataQuality } from "@/lib/data-quality";
import { SupplementalAudit } from "./SupplementalAudit";
import { NoPayerResponse } from "./NoPayerResponse";
import { safeReport } from "@/lib/report-safe";
import { Alert } from "@/components/ui";
import { OverviewV1 } from "./OverviewV1";

type Key =
  | "overview"
  | "summary"
  | "score"
  | "teams"
  | "recovery"
  | "roles"
  | "approach"
  | "revenue"
  | "denials"
  | "underpay"
  | "coding"
  | "bundling"
  | "compliance"
  | "workflow"
  | "scorecards"
  | "encounters"
  | "compare"
  | "plan"
  | "findings"
  | "checks";

/** One component renders the web report and the PDF (print) from the same payload (PRD 11). */
export function ReportView({
  p,
  runId,
  cta,
  onAppealList,
  readOnly,
  liveData = true,
  dataQuality,
  orgId,
  reportId,
}: {
  p: ReportPayload;
  runId?: string;
  reportId?: string;
  cta?: ReactNode;
  onAppealList?: (kind: "underpayments" | "denials") => void;
  readOnly?: boolean;
  liveData?: boolean;
  dataQuality?: DataQuality | null;
  orgId?: string;
}) {
  const absentSections = new Set<Key>(
    ([ ["revenue", p.revenue_cycle], ["denials", p.denials], ["underpay", p.underpayments],
       ["coding", p.coding], ["bundling", p.bundling], ["compliance", p.compliance],
       ["workflow", p.workflow] ] as [Key, unknown][]).filter(([, value]) => value == null).map(([key]) => key),
  );
  p = safeReport(p);
  const dq = dataQuality ?? p.data_quality ?? null;
  const [tab, setTab] = useState<Key>(p.overview_v1 && p.meta.tier === 1 ? "overview" : "summary");
  const [draft, setDraft] = useState<ActionDraft | null>(null);
  const tier2 = p.meta.tier === 2;
  // Free plan: the server sends a summary copy only (plan_locked); detail sections are not in the payload.
  const locked = !!(p as { plan_locked?: boolean }).plan_locked;
  const tabs: [Key, string][] = locked
    ? [
        ["summary", "Summary"],
        ["compliance", "Compliance screening"],
        ["findings", "All findings"],
        ["approach", "Our approach"],
        ["checks", "Audit criteria"],
      ]
    : tier2
      ? [
          ["summary", "Summary"],
          ["teams", "Where it breaks"],
          ["scorecards", "Provider scorecards"],
          ...(liveData && runId ? [["encounters", "Encounter detail"] as [Key, string]] : []),
          ...(p.comparison ? [["compare", "Re-audit comparison"] as [Key, string]] : []),
          ["roles", "Recommendations"],
          ["plan", "Action tracker"],
          ["findings", "Findings"],
          ["approach", "Our approach"],
          ["checks", "Audit criteria"],
        ]
      : [
          ["overview", "Overview"],
          ["summary", "Summary"],
          ["score", "Practice scorecard"],
          ["teams", "Where it breaks"],
          ["revenue", "A/R and revenue cycle"],
          ["denials", "Denials"],
          ["underpay", "Underpayments"],
          ["coding", "Coding patterns"],
          ["bundling", "Bundling and edits"],
          ["compliance", "Compliance screening"],
          ["workflow", "Front-end workflow"],
          ["scorecards", "Provider scorecards"],
          ["recovery", "Recovery and action plan"],
          ["roles", "Recommendations"],
          ["findings", "All findings"],
          ["plan", "Action tracker"],
          ["approach", "Our approach"],
          ["checks", "Audit criteria"],
        ];
  const onAction =
    !readOnly && runId && liveData
      ? (f: Finding) => {
          setTab("plan");
          setDraft({
            finding_id: f.id,
            title: f.fix ?? f.title,
            type: "template_fix",
            status: "open",
          });
        }
      : undefined;

  const render = (k: Key) => {
    if (absentSections.has(k)) return <Alert kind="info">Not available</Alert>;
    switch (k) {
      case "overview":
        return p.overview_v1 ? (
          <OverviewV1
            p={p}
            reportId={liveData ? reportId : undefined}
            onAction={onAction}
            readOnly={readOnly}
          />
        ) : (
          <Alert kind="info" title="Overview not saved with this report">
            Re-run audit to see this view. All sections saved with this report remain available in the other tabs.
          </Alert>
        );
      case "summary":
        return (
          <div data-tour="report-headline">
            <Summary p={p} cta={cta} />
          </div>
        );
      case "score":
        return (
          <div data-tour="report-score">
            <Scorecard p={p} />
          </div>
        );
      case "teams":
        return <TeamGaps p={p} />;
      case "recovery":
        return <Recovery p={p} />;
      case "roles":
        return <Recommendations p={p} />;
      case "approach":
        return <Approach cta={cta} />;
      case "revenue":
        return <><RevenueCycle p={p} />{p.supplemental_audit && <SupplementalAudit value={p.supplemental_audit} />}{p.no_payer_response && <NoPayerResponse value={p.no_payer_response} />}</>;
      case "denials":
        return (
          <Denials
            p={p}
            onDownloadAppeals={onAppealList ? () => onAppealList("denials") : undefined}
          />
        );
      case "underpay":
        return (
          <Underpayments
            p={p}
            onDownloadAppeals={onAppealList ? () => onAppealList("underpayments") : undefined}
          />
        );
      case "coding":
        return <Coding p={p} />;
      case "bundling":
        return <Bundling p={p} />;
      case "compliance":
        return <Compliance p={p} />;
      case "workflow":
        return <Workflow p={p} />;
      case "scorecards":
        return <Scorecards p={p} />;
      case "encounters":
        return runId ? <Tier2Encounters runId={runId} /> : null;
      case "compare":
        return <Comparison p={p} />;
      case "plan":
        return (
          <ActionPlan
            runId={liveData ? runId : undefined}
            top={p.action_plan}
            readOnly={readOnly}
            draft={draft}
            setDraft={setDraft}
          />
        );
      case "findings":
        return <FindingsList findings={p.findings} noPayerResponse={p.no_payer_response} onAction={onAction} />;
      case "checks":
        return <Checks p={p} />;
    }
  };
  return (
    <div>
      {dq && (
        <div className="mb-4">
          <DataQualityBox dq={dq} orgId={liveData ? orgId : undefined} />
        </div>
      )}
      <div className="no-print">
        <Tabs tabs={tabs} active={tab} onChange={setTab} />
        {render(tab)}
      </div>
      {/* PDF: every section in order */}
      <div className="print-only">
        {tabs
          .filter(([k]) => k !== "plan")
          .map(([k, label], i) => (
            <div key={k} className={i > 0 ? "print-break" : ""}>
              {i > 0 && <div className="eyebrow mb-3 border-b border-brand-800 pb-2">{label}</div>}
              {render(k)}
            </div>
          ))}
      </div>
    </div>
  );
}

function Checks({ p }: { p: ReportPayload }) {
  return (
    <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
      {p.checks.map((c) => (
        <div
          key={c.engine}
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm"
        >
          <span>{ENGINE_LABEL[c.engine] ?? c.engine}</span>
          <span className={c.status === "done" ? "text-emerald-700" : "text-slate-500"}>
            {c.status === "done" ? "Complete" : (c.message ?? "Not available")}
          </span>
        </div>
      ))}
      <div className="px-4 py-3 text-sm text-muted-foreground">Payments vs fee schedule; charges vs NCCI, MUE, LCD and modifier guidelines; insurance A/R and denials follow the recorded check statuses above.</div>
      {[["Patient A/R",p.supplemental_audit?.patient_ar.status],["Rejections",p.supplemental_audit?.rejections.status],["Adjustments in payment data",p.supplemental_audit?.adjustments.status]].map(([label,status]) => <div key={label} className="flex justify-between gap-3 px-4 py-2 text-sm"><span>{label}</span><span>{p.plan_locked ? "Included in paid plans" : status === "ok" ? "Complete" : "Not enough data to assess"}</span></div>)}
    </div>
  );
}
