import type { ReportPayload } from "@/types";
import { STATUS_LABEL, STATUS_TONE, benchmarks, practiceScore, type Status } from "@/lib/insights";
import { Section } from "./common";
import { reportWording } from "@/lib/report-wording";

export function StatusPill({ status }: { status: Status }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_TONE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
const barColor = (s: number) => (s < 4 ? "bg-accent-600" : s < 7 ? "bg-amber-500" : "bg-brand-600");

/** Practice score out of 100 from eight areas scored 0-10 by rules, plus the benchmark table. */
export function Scorecard({ p }: { p: ReportPayload }) {
  const s = practiceScore(p);
  const rows = benchmarks(p);
  const pos = (n: number) => `${Math.max(0, Math.min(100, n))}%`;
  return (
    <div>
      <Section
        title={s.total === null ? "Practice score" : `Practice score: ${s.total}/100. Target: 85+.`}
        subtitle="Eight areas of the revenue cycle, each scored 0 to 10 from the practice's own data. A well-run practice scores 85 or higher."
      >
        <div className="report-section grid gap-6 md:grid-cols-[200px_1fr] md:items-center">
          <div className="rounded-lg bg-brand-800 p-5 text-center text-white">
            <div className="font-serif text-6xl font-bold">{s.total ?? "-"}</div>
            <div className="text-sm text-brand-100">out of 100</div>
            <div
              className={`mt-2 text-xs font-semibold uppercase tracking-wider ${s.band === "on_target" ? "text-emerald-300" : "text-accent-100"}`}
            >
              {s.grade}
            </div>
          </div>
          <div>
            <div className="score-spectrum relative h-3 rounded-full">
              {s.total !== null && (
                <Marker at={pos(s.total)} label={`Today: ${s.total}`} tone="text-accent-700" />
              )}
              <Marker
                at={pos(s.target90)}
                label={`90d: ${s.target90}`}
                tone="text-amber-700"
                below
              />
              <Marker at={pos(s.target180)} label="6m: 85+" tone="text-brand-800" />
            </div>
            <div className="mt-9 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>0-39 Critical</span>
              <span>40-74 Needs work</span>
              <span>75-84 Stable</span>
              <span>85-100 Best practice</span>
            </div>
          </div>
        </div>
        <div className="mt-6 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {s.categories.map((c) => (
            <div
              key={c.key}
              className="report-section grid gap-2 px-4 py-3 sm:grid-cols-[1fr_minmax(160px,40%)_88px] sm:items-center"
            >
              <div>
                <div className="font-medium text-slate-800">{c.label}</div>
                <div className="text-xs text-slate-500">{reportWording(c.evidence)}</div>
              </div>
              <div className="relative h-2.5 rounded-full bg-slate-100">
                {c.score !== null && (
                  <div
                    className={`h-full rounded-full ${barColor(c.score)}`}
                    style={{ width: `${c.score * 10}%` }}
                  />
                )}
                <div
                  className="absolute -top-1 h-4 w-0.5 bg-emerald-600"
                  style={{ left: "85%" }}
                  title="Target 8.5"
                />
              </div>
              <div className="whitespace-nowrap text-right font-semibold text-slate-800">
                {c.score === null ? (
                  <span className="text-xs font-normal text-slate-400">No data</span>
                ) : (
                  `${c.score} / 10`
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Today: {s.total ?? "No data"} / 100 · 90-day target: {s.target90} / 100 · 6-month target:{" "}
          {s.target180}+ / 100. Areas without enough data are left out of the score instead of
          counting as zero. Green line = target.
        </p>
      </Section>

      <Section
        title="Against industry benchmarks"
        subtitle="Benchmarks from MGMA, HFMA and AMA ranges used across the industry. Where the files do not contain the data, we say so."
      >
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full text-sm">
            <thead className="bg-brand-800 text-left text-white">
              <tr>
                {["Metric", "Practice", "Benchmark", "Gap", "Status"].map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.metric} className="even:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-800">{r.metric}</td>
                  <td className="px-3 py-2">{r.practice}</td>
                  <td className="px-3 py-2 text-slate-600">{r.benchmark}</td>
                  <td className="px-3 py-2 text-slate-600">{r.gap}</td>
                  <td className="px-3 py-2">
                    <StatusPill status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function Marker({
  at,
  label,
  tone,
  below,
}: {
  at: string;
  label: string;
  tone: string;
  below?: boolean;
}) {
  return (
    <div className="absolute" style={{ left: at }}>
      <div className="absolute -top-1 h-5 w-0.5 -translate-x-1/2 bg-slate-700" />
      <div
        className={`absolute ${below ? "top-5" : "-top-6"} -translate-x-1/2 whitespace-nowrap text-xs font-semibold ${tone}`}
      >
        {label}
      </div>
    </div>
  );
}
