import { useState, type ReactNode } from "react";
import { btnOutline } from "@/components/onboarding/ui";
import { money, moneyRound } from "@/lib/audit-format";

export const DISCLAIMER =
  "This report is based on a limited screening sample and data provided by the practice. Findings identify potential areas of risk and opportunity and are not a determination of overpayment, fraud, or legal liability. Dollar amounts are estimates. Practices with potential overpayment findings should consult qualified healthcare counsel before taking action.";

export type Level = "good" | "fair" | "bad" | "none";
export const LEVEL: Record<Level, [string, string]> = {
  good: ["Good", "border-green-300 bg-green-50 text-green-800"],
  fair: ["Fair", "border-amber-300 bg-amber-50 text-amber-800"],
  bad: ["Needs attention", "border-red-300 bg-red-50 text-red-800"],
  none: ["No data", "border-border bg-muted text-muted-foreground"],
};
export const SEV: Record<string, string> = {
  high: "bg-red-100 text-red-800",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-muted text-foreground",
};
export const JOB: Record<string, string> = {
  done: "bg-green-100 text-green-800",
  skipped: "bg-amber-100 text-amber-800",
  failed: "bg-red-100 text-red-800",
};

export function Tile({ title, level, value, note, children }: { title: string; level: Level; value: string; note?: string; children?: ReactNode }) {
  const [label, cls] = LEVEL[level];
  return (
    <div className={`break-inside-avoid rounded-lg border p-5 ${cls}`}>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        <span className="text-sm font-semibold">{label}</span>
      </div>
      <p className="mt-2 text-3xl font-bold">{value}</p>
      {note && <p className="mt-1 text-sm">{note}</p>}
      {children}
    </div>
  );
}

export function Headline({ usd, high, medium }: { usd: unknown; high: number; medium: number }) {
  return (
    <section className="mt-8 flex flex-col gap-6 md:flex-row md:items-center">
      <div className="flex-1">
        <p className="text-5xl font-bold text-green-700 sm:text-6xl">{moneyRound(usd)}</p>
        <p className="mt-2 text-lg text-muted-foreground">Estimated annual revenue opportunity</p>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">Compliance items</p>
        <span className="rounded-md border border-red-300 bg-red-50 px-4 py-2 font-semibold text-red-800">High risk: {high}</span>
        <span className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 font-semibold text-amber-800">Medium risk: {medium}</span>
      </div>
    </section>
  );
}

export function MoneyList({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">Where the money is</h2>
      <div className="mt-3 divide-y divide-border rounded-lg border border-border">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between gap-4 px-4 py-3 text-base">
            <span>{r.label}</span><span className="font-semibold">{r.value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export type FindingRow = { id: string; title: string; detail?: string; severity?: string; dollar_impact?: number | null; fix_recommendation?: string };

export function FindingsTable({ findings }: { findings: FindingRow[] }) {
  const [all, setAll] = useState(false);
  return (
    <section className="mt-10 print:mt-0 print:break-before-page">
      <h2 className="text-xl font-semibold">Top findings</h2>
      {findings.length === 0 ? (
        <p className="mt-3 text-muted-foreground">No findings for this audit.</p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-lg border border-border print:overflow-visible">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr><th className="p-3">Finding</th><th className="p-3">Severity</th><th className="p-3 text-right">Impact</th><th className="p-3">How to fix</th></tr>
            </thead>
            <tbody>
              {findings.map((f, i) => (
                <tr key={f.id} className={`break-inside-avoid border-t border-border align-top ${!all && i >= 10 ? "hidden print:table-row" : ""}`}>
                  <td className="p-3"><p className="font-semibold">{f.title}</p>{f.detail && <p className="text-muted-foreground">{f.detail}</p>}</td>
                  <td className="p-3"><span className={`rounded px-2 py-0.5 text-xs font-semibold capitalize ${SEV[f.severity ?? ""] ?? "bg-muted text-foreground"}`}>{f.severity ?? "—"}</span></td>
                  <td className="whitespace-nowrap p-3 text-right font-semibold">{Number(f.dollar_impact) ? <span className="text-green-700">{money(f.dollar_impact)}</span> : "—"}</td>
                  <td className="p-3">{f.fix_recommendation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {findings.length > 10 && (
        <button className={`${btnOutline} mt-3 print:hidden`} onClick={() => setAll((a) => !a)}>
          {all ? "Show top 10" : `Show all (${findings.length})`}
        </button>
      )}
    </section>
  );
}

export function ChecksList({ jobs }: { jobs: { id: string; name: string; status: string; label?: string; note?: string | null }[] }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">Checks run</h2>
      <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
        {jobs.map((j) => (
          <li key={j.id} className="px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">{j.name}</span>
              <span className={`rounded px-2 py-0.5 text-xs font-semibold capitalize ${JOB[j.status] ?? "bg-muted"}`}>{j.label ?? j.status}</span>
            </div>
            {j.note && <p className="mt-1 text-sm text-muted-foreground">{j.note}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Disclaimer() {
  return <aside className="mt-10 break-inside-avoid rounded-lg border border-border bg-muted p-5 text-sm text-muted-foreground">{DISCLAIMER}</aside>;
}
