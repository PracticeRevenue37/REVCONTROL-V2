import { Link } from "@/lib/router-compat";
import type { ReportPayload } from "@/types";
import { SeverityBadge } from "@/components/ui";
import { date, usd } from "@/lib/format";
import { practiceScore, teamGaps } from "@/lib/insights";
import { KpiTiles } from "./KpiTiles";

const barColor = (s: number) => (s < 4 ? "bg-accent-600" : s < 7 ? "bg-amber-500" : "bg-brand-600");

/** Live practice-health dashboard built from the latest published report (portal home). */
export function HealthDashboard({ p, runId }: { p: ReportPayload; runId: string }) {
  const s = practiceScore(p);
  const teams = teamGaps(p).filter((t) => t.count > 0).sort((a, b) => b.usd - a.usd);
  const top = (p.findings ?? []).filter((f) => f.direction !== "info").slice(0, 4);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
        <div className="rounded-xl bg-brand-800 p-5 text-white">
          <div className="text-xs uppercase tracking-wider text-brand-200">Practice score</div>
          <div className="font-serif text-6xl font-bold">{s.total ?? "-"}</div>
          <div className="text-sm text-brand-100">out of 100 · target 85+</div>
          <div className="mt-2 text-xs font-semibold uppercase tracking-wider text-accent-100">{s.grade}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div><div className="text-xs uppercase tracking-wider text-slate-500">Estimated annual revenue opportunity</div>
              <div className="font-serif text-4xl font-bold text-brand-800">{usd(p.headline.usd)}</div></div>
            <div className="text-xs text-slate-500">Data {date(p.meta.period_start)} – {date(p.meta.period_end)}</div>
          </div>
          <div className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {s.categories.map((c) => (
              <div key={c.key} className="flex items-center gap-3 text-sm">
                <span className="w-44 flex-none truncate text-slate-700" title={c.label}>{c.label}</span>
                <span className="relative h-2 flex-1 rounded-full bg-slate-100">{c.score !== null && <span className={`absolute inset-y-0 left-0 rounded-full ${barColor(c.score)}`} style={{ width: `${c.score * 10}%` }} />}</span>
                <span className="w-10 flex-none text-right font-medium">{c.score ?? "-"}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <KpiTiles kpis={p.kpis ?? []} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-base">Top priorities</h3>
          <ul className="mt-3 divide-y divide-slate-100">
            {top.map((f) => (
              <li key={f.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <span className="text-slate-800">{f.title}{f.fix && <span className="block text-xs text-slate-500">{f.fix}</span>}</span>
                <span className="flex flex-none items-center gap-2"><SeverityBadge severity={f.severity} />{Number(f.dollar_impact) > 0 && <b className="text-brand-800">{usd(f.dollar_impact)}</b>}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-base">Where it breaks, by team</h3>
          <ul className="mt-3 divide-y divide-slate-100">
            {teams.map((t) => (
              <li key={t.team} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-slate-800">{t.label} <span className="text-xs text-slate-500">· {t.count} finding{t.count > 1 ? "s" : ""}</span></span>
                <span className="flex items-center gap-2">{t.worst && <SeverityBadge severity={t.worst} />}{t.usd > 0 && <b className="text-brand-800">{usd(t.usd)}</b>}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Link to={`/app/audits/${runId}/report`} className="inline-flex rounded-md bg-brand-800 px-4 py-2 text-sm font-medium text-white no-underline hover:bg-brand-700">Open the full report</Link>
    </div>
  );
}
