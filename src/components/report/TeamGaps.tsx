import type { ReportPayload } from "@/types";
import { SeverityBadge } from "@/components/ui";
import { usd } from "@/lib/format";
import { teamGaps } from "@/lib/insights";
import { Section } from "./common";
import { reportWording } from "@/lib/report-wording";

/** Where the process breaks: findings grouped by the team that owns the fix. */
export function TeamGaps({ p }: { p: ReportPayload }) {
  const gaps = teamGaps(p);
  const open = gaps.filter((g) => g.count > 0).length;
  return (
    <Section
      title={
        open >= 3
          ? "This is not an effort problem. It is an ownership problem."
          : "Where the process breaks"
      }
      subtitle="The same issues come back when the hand-offs between front desk, charge entry, coding, billing and management are not owned. Each finding is assigned to the team that can fix it. Owner totals include unrecoverable items; opportunity total excludes them."
    >
      <div className="divide-y divide-slate-200 border-y border-slate-200">
        {gaps.map((g) => (
          <div key={g.team} className="report-section grid gap-3 py-5 md:grid-cols-[220px_1fr]">
            <div>
              <div className="font-serif text-lg font-semibold text-brand-800">{g.label}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                {g.worst ? (
                  <SeverityBadge severity={g.worst} />
                ) : (
                  <span className="text-emerald-700">No issues</span>
                )}
                {g.count > 0 && (
                  <span className="text-slate-500">
                    {g.count} finding{g.count > 1 ? "s" : ""}
                  </span>
                )}
                {g.usd > 0 && (
                  <span className="font-semibold text-brand-800">Estimate {usd(g.usd)}</span>
                )}
              </div>
            </div>
            <div>
              <p className="font-medium text-slate-800">{reportWording(g.headline)}</p>
              {g.evidence.length > 0 && (
                <p className="mt-1 text-sm text-slate-500">Evidence: {reportWording(g.evidence.join("; "))}.</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
