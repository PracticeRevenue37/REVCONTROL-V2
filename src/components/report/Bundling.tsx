import type { ReportPayload } from "@/types";
import { SeverityBadge, Stat } from "@/components/ui";
import { num, usd } from "@/lib/format";
import { NotEnoughData, Section } from "./common";
import { groupReportFindings } from "@/lib/report-finding-groups";
import { reportWording } from "@/lib/report-wording";

export function Bundling({ p }: { p: ReportPayload }) {
  const b = p.bundling;
  if (b.status === "insufficient_data")
    return <NotEnoughData message="NCCI reference data is not loaded yet." />;
  return (
    <div>
      <Section
        title="NCCI bundling and unit edits"
        subtitle="Applied to Medicare and Medicaid; commercial claims checked as an industry-standard rule"
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Stat
            label="Code pairs without the needed modifier"
            value={num(b.ptp_pairs_without_modifier ?? 0)}
          />
          <Stat
            label="Avoidable bundling denials (per year)"
            value={usd(b.bundling_avoidable_usd)}
            tone="money"
          />
          <Stat
            label="Encounters over MUE unit limits"
            value={num(b.mue_encounters ?? 0)}
            tone={Number(b.mue_encounters) > 0 ? "warn" : "default"}
          />
        </div>
        <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
          {groupReportFindings(b.findings).map((f, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
              <span>{reportWording(f.title)}</span>
              <span className="flex items-center gap-2">
                <SeverityBadge severity={f.severity} />
                {Number(f.dollar_impact) > 0 && (
                  <strong className="text-brand-800">{usd(f.dollar_impact)}</strong>
                )}
              </span>
            </li>
          ))}
          {b.findings.length === 0 && (
            <li className="px-4 py-3 text-sm text-slate-500">No bundling issues found.</li>
          )}
        </ul>
      </Section>
    </div>
  );
}
