import type { Kpi } from "@/types";

const TONE: Record<string, [string, string]> = {
  good: ["border-emerald-200 bg-emerald-50 text-emerald-800", "On target"],
  fair: ["border-amber-200 bg-amber-50 text-amber-800", "Watch"],
  poor: ["border-red-200 bg-red-50 text-red-800", "Needs attention"],
  na: ["border-slate-200 bg-slate-50 text-slate-600", "Not enough data"],
};
/** KPI tiles colored against benchmark, always with a text label (PRD 11.1, 12.4). */
export function KpiTiles({ kpis, compact }: { kpis: Kpi[]; compact?: boolean }) {
  return (
    <div className={`grid gap-3 sm:grid-cols-2 ${compact ? "" : "lg:grid-cols-4"}`}>
      {kpis.map((k) => {
        const [cls, label] = TONE[k.status] ?? TONE.na;
        return (
          <div key={k.key} className={`rounded-lg border p-4 ${cls}`}>
            <div className="text-xs font-medium uppercase tracking-wide opacity-80">{k.label}</div>
            <div className="mt-1 text-2xl font-semibold">
              {k.value === null || k.value === undefined
                ? "-"
                : `${k.value}${k.unit === "%" ? "%" : ""}`}
              {k.unit === "days" && k.value !== null ? (
                <span className="text-base font-normal"> days</span>
              ) : null}
            </div>
            <div className="mt-1 text-xs">
              {label} · target {k.benchmark}
            </div>
          </div>
        );
      })}
    </div>
  );
}
