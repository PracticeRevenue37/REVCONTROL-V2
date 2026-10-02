import type { ReportPayload } from "@/types";
import { ROLE_LABEL, practiceScore, roleActions, targets, type Role, type Timing } from "@/lib/insights";
import { Section } from "./common";

const TIMING_TONE: Record<Timing, string> = {
  "Week 1": "border-accent-500 text-accent-700", "30 days": "border-amber-500 text-amber-700",
  "60-90 days": "border-brand-500 text-brand-700", Ongoing: "border-emerald-500 text-emerald-700",
};

/** Recommendations by role (owner, practice manager, billing team) and the targets to hold the team to. */
export function Recommendations({ p }: { p: ReportPayload }) {
  const roles = roleActions(p);
  const rows = targets(p, practiceScore(p));
  return (
    <div>
      {(Object.keys(roles) as Role[]).map((r) => (
        <Section key={r} title={ROLE_LABEL[r]}>
          <ol className="divide-y divide-slate-100 border-y border-slate-200">
            {roles[r].map((a, i) => (
              <li key={a.title} className="report-section flex items-start gap-4 py-3">
                <span className="w-6 flex-none font-serif text-lg font-semibold text-brand-800">{i + 1}</span>
                <div className="min-w-0 flex-1"><div className="font-semibold text-slate-800">{a.title}</div>{a.detail && <div className="text-sm text-slate-500">{a.detail}</div>}</div>
                <span className={`flex-none whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${TIMING_TONE[a.timing]}`}>{a.timing}</span>
              </li>
            ))}
          </ol>
        </Section>
      ))}
      {rows.length > 0 && (
        <Section title="Targets to hold the team to">
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full text-sm">
              <thead className="bg-brand-800 text-left text-white"><tr>{["Metric", "Today", "90 days", "6 months"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((t) => <tr key={t.metric} className="even:bg-slate-50"><td className="px-3 py-2 font-medium">{t.metric}</td><td className="px-3 py-2">{t.today}</td><td className="px-3 py-2">{t.d90}</td><td className="px-3 py-2">{t.m6}</td></tr>)}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </div>
  );
}
