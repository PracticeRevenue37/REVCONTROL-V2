import type { ReportPayload } from "@/types";
import { usd } from "@/lib/format";
import { recoveryOutlook, timedPlan } from "@/lib/insights";
import { Section } from "./common";
import { reportWording } from "@/lib/report-wording";

const LIKELY_TONE: Record<string, string> = {
  High: "text-emerald-700",
  Medium: "text-amber-700",
  "Needs review": "text-slate-600",
  "Prevent going forward": "text-brand-700",
};

/** Recovery outlook (what can come back, how likely) and the timed action plan. */
export function Recovery({ p }: { p: ReportPayload }) {
  const rows = recoveryOutlook(p);
  const plan = timedPlan(p);
  const total = rows.reduce((s, r) => s + r.usd, 0);
  return (
    <div>
      <Section
        title="Recovery outlook"
        subtitle="What the opportunity is made of, and how likely each part is to come back. Estimates, based on the uploaded data."
      >
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full text-sm">
            <thead className="bg-brand-800 text-left text-white">
              <tr>
                {["Bucket", "Estimate", "Likelihood", "Basis"].map((h) => (
                  <th
                    key={h}
                    className={`px-3 py-2 font-semibold ${h === "Estimate" ? "text-right" : ""}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.bucket} className="even:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-800">{r.bucket}</td>
                  <td className="px-3 py-2 text-right font-semibold text-brand-800">
                    {usd(r.usd)}
                  </td>
                  <td className={`px-3 py-2 font-medium ${LIKELY_TONE[r.likelihood]}`}>
                    {r.likelihood}
                  </td>
                  <td className="px-3 py-2 text-slate-600">{r.basis}</td>
                </tr>
              ))}
              <tr className="bg-brand-50 font-semibold">
                <td className="px-3 py-2">Total annual opportunity — Estimate</td>
                <td className="px-3 py-2 text-right text-brand-800">{usd(total)}</td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
        </div>
      </Section>
      <Section
        title="Action plan"
        subtitle="The highest-risk items first. Each item comes from a finding in this report."
      >
        <div className="grid gap-4 md:grid-cols-3">
          {(Object.keys(plan) as (keyof typeof plan)[]).map((k) => (
            <div
              key={k}
              className="report-section rounded-lg border border-slate-200 border-t-4 border-t-brand-800 p-4"
            >
              <div className="font-serif font-semibold text-brand-800">
                {k === "Week 1"
                  ? "First two weeks"
                  : k === "30 days"
                    ? "Within 30 days"
                    : "Within 60-90 days"}
              </div>
              {plan[k].length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">Nothing urgent here.</p>
              ) : (
                <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-slate-700">
                  {plan[k].map((a) => (
                    <li key={a.title}>
                      {reportWording(a.title)}
                      {a.usd > 0 && (
                        <span className="text-slate-500"> (Estimate {usd(a.usd)})</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
