import { useState } from "react";
import type { ReportPayload } from "@/types";
import {
  ROLE_LABEL,
  practiceScore,
  roleActions,
  targets,
  timedPlan,
  type Role,
  type Timing,
} from "@/lib/insights";
import { Section } from "./common";
import { reportWording } from "@/lib/report-wording";

const TIMING_TONE: Record<Timing, string> = {
  "Week 1": "border-accent-500 text-accent-700",
  "30 days": "border-amber-500 text-amber-700",
  "60-90 days": "border-brand-500 text-brand-700",
  Ongoing: "border-emerald-500 text-emerald-700",
};

const VIEW_LABEL: Record<Role, string> = {
  owner: "Owner view",
  manager: "Practice manager",
  billing: "Billing team",
};

/** Recommendations by role (owner, practice manager, billing team) and the targets to hold the team to. */
export function Recommendations({ p }: { p: ReportPayload }) {
  const roles = roleActions(p);
  const rows = targets(p, practiceScore(p));
  const [view, setView] = useState<Role>("owner");
  if (p.meta.tier === 2) {
    const actions = Object.values(timedPlan(p)).flat();
    return (
      <Section title="Documentation next steps">
        {actions.length ? (
          <ul className="space-y-3">
            {actions.map((action) => (
              <li key={action.title}>{action.title}</li>
            ))}
          </ul>
        ) : (
          <p>No documentation actions identified.</p>
        )}
      </Section>
    );
  }
  return (
    <div>
      <div
        className="no-print mb-6 inline-flex w-full flex-wrap gap-1 rounded-lg border border-line bg-white p-1 sm:w-auto"
        role="group"
        aria-label="Show recommendations for"
      >
        {(Object.keys(VIEW_LABEL) as Role[]).map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={view === r}
            onClick={() => setView(r)}
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium sm:flex-none ${view === r ? "bg-brand-800 text-white" : "text-ink-muted hover:bg-slate-100"}`}
          >
            {VIEW_LABEL[r]}
          </button>
        ))}
      </div>
      {(Object.keys(roles) as Role[]).map((r) => (
        <div key={r} className={r === view ? "" : "hidden print:block"}>
          <Section title={ROLE_LABEL[r]}>
            <ol className="divide-y divide-slate-100 border-y border-slate-200">
              {roles[r].map((a, i) => (
                <li key={a.title} className="report-section flex items-start gap-4 py-3">
                  <span className="w-6 flex-none font-serif text-lg font-semibold text-brand-800">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-800">{reportWording(a.title)}</div>
                    {a.detail && <div className="text-sm text-slate-500">{reportWording(a.detail)}</div>}
                  </div>
                  <span
                    className={`flex-none whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${TIMING_TONE[a.timing]}`}
                  >
                    {a.timing}
                  </span>
                </li>
              ))}
            </ol>
          </Section>
        </div>
      ))}
      {rows.length > 0 && (
        <Section title="Targets to hold the team to">
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full text-sm">
              <thead className="bg-brand-800 text-left text-white">
                <tr>
                  {["Metric", "Today", "90 days", "6 months"].map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((t) => (
                  <tr key={t.metric} className="even:bg-slate-50">
                    <td className="px-3 py-2 font-medium">{t.metric}</td>
                    <td className="px-3 py-2">{t.today}</td>
                    <td className="px-3 py-2">{t.d90}</td>
                    <td className="px-3 py-2">{t.m6}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </div>
  );
}
