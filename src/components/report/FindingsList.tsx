import { useMemo, useState } from "react";
import type { Finding, ReportPayload } from "@/types";
import { Select, SeverityBadge } from "@/components/ui";
import { ENGINE_LABEL, usd } from "@/lib/format";
import { Section } from "./common";
import { documentationGapLabel, documentationTitle, isDocumentationGap } from "@/lib/documentation-report";
import { reportWording } from "@/lib/report-wording";
import { groupReportFindings } from "@/lib/report-finding-groups";

export function FindingsList({
  findings,
  noPayerResponse,
  title = "All findings",
  onAction,
}: {
  findings: Finding[];
  noPayerResponse?: ReportPayload["no_payer_response"];
  title?: string;
  onAction?: (f: Finding) => void;
}) {
  const [engine, setEngine] = useState("");
  const engines = useMemo(() => [...new Set(findings.map((f) => f.engine))], [findings]);
  const rows = groupReportFindings(findings, noPayerResponse).filter((f) => !engine || f.engine === engine);
  return (
    <Section title={title} subtitle="Ranked by priority (dollar impact and compliance severity)">
      <div className="no-print mb-3 max-w-xs">
        <Select
          value={engine}
          onChange={(e) => setEngine(e.target.value)}
          placeholder="All checks"
          options={engines.map((e) => [e, ENGINE_LABEL[e] ?? e] as [string, string])}
        />
      </div>
      <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
        {rows.map((f) => (
          <div key={f.id} className="report-section px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-medium text-slate-800">
                  {reportWording(f.engine === "chart_review" ? documentationTitle(f.title) : f.title)}
                </div>
                <div className="text-xs text-slate-500">
                  {ENGINE_LABEL[f.engine] ?? f.engine}
                  {f.provider ? ` · ${f.provider}` : ""}
                  {f.priority ? ` · priority ${f.priority}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isDocumentationGap(f) ? (
                  <span className="font-semibold text-slate-700">{documentationGapLabel(f.dollar_impact)}</span>
                ) : (
                  <>
                    {f.severity && <SeverityBadge severity={f.severity} />}
                    {Number(f.dollar_impact) > 0 && (
                      <span
                        className={`font-semibold ${f.direction === "overcode" ? "text-amber-700" : "text-brand-800"}`}
                      >
                        {f.engine === "denials" ? "Estimate " : ""}
                        {usd(f.dollar_impact)}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
            {(f as { locked?: boolean }).locked && (
              <p className="mt-1 text-sm text-slate-600">
                Included in paid plans —{" "}
                <a className="font-medium text-brand-700 hover:underline" href="/app/unlock">
                  Unlock with Essentials
                </a>
              </p>
            )}
            {f.detail && <p className="mt-1 text-sm text-slate-600">{reportWording(f.detail)}</p>}
            {f.fix && <p className="mt-1 text-sm text-brand-800">Recommended fix: {reportWording(f.fix)}</p>}
            {onAction && (
              <button
                className="no-print mt-1 text-xs font-medium text-brand-700 hover:underline"
                onClick={() => onAction(f)}
              >
                + Add to action plan
              </button>
            )}
          </div>
        ))}
        {rows.length === 0 && (
          <div className="px-4 py-6 text-center text-sm text-slate-500">No findings.</div>
        )}
      </div>
    </Section>
  );
}
