import type { ReactNode } from "react";
import type { ReportPayload } from "@/types";
import { SeverityBadge } from "@/components/ui";
import { BUCKET_LABEL, usd, usdCents } from "@/lib/format";
import { KpiTiles } from "./KpiTiles";
import { TEAM_LABEL, teamOf } from "@/lib/insights";
import type { Finding } from "@/types";
import { Cover } from "./Cover";
import { Section } from "./common";
import { documentationGapLabel, documentationTitle, isDocumentationGap } from "@/lib/documentation-report";
import { reportSummary } from "@/lib/report-display";
import { reportWording } from "@/lib/report-wording";
import { groupReportFindings } from "@/lib/report-finding-groups";
import { dataReviewed } from "@/lib/report-data-reviewed";

/** Executive summary = page 1 of the PDF (PRD 11.1). */
export function Summary({ p, cta }: { p: ReportPayload; cta?: ReactNode }) {
  const tier2 = p.meta.tier === 2;
  const top5 = groupReportFindings(p.findings ?? [], p.no_payer_response)
    .slice(0, 5)
    .map((f) => (tier2 ? { ...f, title: documentationTitle(f.title) } : f));
  const buckets = Object.entries(p.headline.buckets ?? {}).filter(([, v]) => Number(v) > 0);
  const reviewed = dataReviewed(p);
  const count = (v: number | null) => v === null ? "Not available" : v.toLocaleString("en-US");
  return (
    <div>
      <Cover p={p} />
      <Section title="Data reviewed">
        {p.plan_locked ? <p className="text-muted-foreground">Included in paid plans</p> : <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            ["Unique claims", count(reviewed.claims)], ["Service lines", count(reviewed.lines)],
            ["Billed", reviewed.billed === null ? "Not available" : usdCents(reviewed.billed)],
            ["Insurance paid", reviewed.paid === null ? "Not available" : usdCents(reviewed.paid)],
            ["Denied claims (full and partial)", count(reviewed.denied_claims)],
            ["Fully / partially denied", `${count(reviewed.fully_denied)} / ${count(reviewed.partially_denied)}`],
            ["Rejected claims", count(reviewed.rejections)], ["A/R as of", reviewed.ar_as_of ?? "Not available"],
          ].map(([label, value]) => <div key={label}><dt className="text-sm text-ink-muted">{label}</dt><dd className="font-semibold text-foreground">{value}</dd></div>)}
        </dl>}
      </Section>
      {p.meta.data_warning && <p className="mb-4 text-sm text-amber-700">{reportWording(p.meta.data_warning)}</p>}
      {top5.length > 0 && <FixFirst findings={top5.slice(0, 3)} />}
      {p.kpis?.length > 0 && (
        <div className="report-section mb-8">
          <KpiTiles kpis={p.kpis} />
        </div>
      )}

      {(
        <Section title="The bottom line">
          <div className="space-y-3 text-slate-700">
            {(p.plan_locked ? ["Included in paid plans"] : reportSummary(p)).map((t, i) => (
              <p key={i}>{reportWording(t)}</p>
            ))}
          </div>
        </Section>
      )}

      {tier2 && p.tier2?.undercoding ? (
        <Section title="Sample and annual projection">
          <p>Illustrative annual projection: {usd(p.tier2.undercoding.annual_estimate_usd)}.</p>
          <p>
            Missed coding in the sample: {usdCents(p.tier2.undercoding.sample_usd)}. This amount is not
            added to the projection.
          </p>
        </Section>
      ) : !tier2 && buckets.length > 0 ? (
        <MoneyMap buckets={buckets} />
      ) : null}

      {top5.length > 0 && <Section title="Top priorities">
        <ol className="divide-y divide-slate-100 rounded-md border border-slate-200">
          {top5.map((f, i) => (
            <li key={f.id} className="flex items-start justify-between gap-4 px-4 py-3">
              <div className="flex gap-3">
                <span className="font-serif font-semibold text-brand-800">{i + 1}</span>
                <div>
                  <div className="font-medium text-slate-800">{reportWording(f.title)}</div>
                  {f.fix && <div className="text-sm text-slate-500">Fix: {reportWording(f.fix)}</div>}
                </div>
              </div>
              <div className="flex flex-none items-center gap-2">
                {isDocumentationGap(f) ? (
                  <span className="font-semibold text-slate-700">{documentationGapLabel(f.dollar_impact)}</span>
                ) : (
                  <>
                    {f.severity && <SeverityBadge severity={f.severity} />}
                    {Number(f.dollar_impact) > 0 && (
                      <span className="font-semibold text-brand-800">
                        {f.engine === "denials" ? "Estimate " : ""}
                        {usd(f.dollar_impact)}
                      </span>
                    )}
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Section>}

      {p.quick_wins && p.quick_wins.count > 0 && <QuickWins p={p} />}

      {!tier2 && p.narrative?.next_steps?.length ? (
        <Section title="Recommended next steps">
          <ol className="list-decimal space-y-1 pl-6 text-slate-700">
            {p.narrative.next_steps.map((s, i) => (
              <li key={i}>{reportWording(s)}</li>
            ))}
          </ol>
        </Section>
      ) : null}
      {cta && <div className="no-print mb-8">{cta}</div>}
      <Disclaimer text={p.disclaimer} />
    </div>
  );
}

export function Disclaimer({ text }: { text: string }) {
  return (
    <p className="report-section rounded-md bg-slate-100 p-4 text-xs leading-relaxed text-slate-600">
      <strong>Disclaimer. </strong>
      {text}
    </p>
  );
}

/** Quick Wins: up to five deterministic fixes from the findings. Free reports show titles + count only. */
function QuickWins({ p }: { p: ReportPayload }) {
  const qw = p.quick_wins;
  if (!qw) return null;
  const detailed = qw.items.some((w) => typeof w.dollar_impact === "number");
  return (
    <Section title={`Quick wins (${qw.count})`}>
      <ol className="divide-y divide-slate-100 rounded-md border border-slate-200">
        {qw.items.map((w, i) => (
          <li key={w.finding_id ?? i} className="flex items-start justify-between gap-4 px-4 py-3">
            <div className="flex gap-3">
              <span className="font-serif font-semibold text-accent-700">{i + 1}</span>
              <div>
                <div className="font-medium text-slate-800">
                  {reportWording(p.meta.tier === 2 ? documentationTitle(w.title) : w.title)}
                </div>
                {w.category && (
                  <div className="text-xs text-slate-500">{w.category.replace(/_/g, " ")}</div>
                )}
                {w.fix && <div className="text-sm text-slate-500">Fix: {reportWording(w.fix)}</div>}
              </div>
            </div>
            {detailed && typeof w.dollar_impact === "number" && w.dollar_impact > 0 && (
              <span className="flex-none font-semibold text-brand-800">
                Estimate {usd(w.dollar_impact)}
              </span>
            )}
          </li>
        ))}
      </ol>
      {!detailed && (
        <p className="mt-2 text-sm text-slate-500">
          Estimated amounts and the claim-level detail for these screening quick wins are included
          in the full report on a paid plan.
        </p>
      )}
    </Section>
  );
}

const MAP_COLORS = [
  "bg-accent-600",
  "bg-accent-500",
  "bg-brand-500",
  "bg-brand-700",
  "bg-brand-900",
  "bg-brand-200",
];
/** Stacked bar of opportunity buckets with the dollar amount under each. */
function MoneyMap({ buckets }: { buckets: [string, number][] }) {
  const total = buckets.reduce((s, [, v]) => s + Number(v), 0) || 1;
  return (
    <Section title="Money map">
      <div className="flex h-5 overflow-hidden rounded-full" aria-hidden>
        {buckets.map(([k, v], i) => (
          <span
            key={k}
            className={MAP_COLORS[i % MAP_COLORS.length]}
            style={{ width: `${(Number(v) / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {buckets.map(([k, v], i) => (
          <li key={k} className="flex items-start gap-2 rounded-md border border-line p-3">
            <span
              className={`mt-1.5 h-3 w-3 flex-none rounded-sm ${MAP_COLORS[i % MAP_COLORS.length]}`}
            />
            <div className="min-w-0">
              <div className="text-sm text-ink-muted">
                {BUCKET_LABEL[k] ?? k} · {Math.round((Number(v) / total) * 100)}%
              </div>
              <div className="tabular font-serif text-xl font-semibold text-brand-800">
                Estimate {usd(v)}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** The three most important findings as cards: severity, dollars, owner team, short explanation. */
export function FixFirst({ findings }: { findings: Finding[] }) {
  return (
    <div className="report-section mb-8">
      <h2 className="mb-3 text-2xl">Fix these first</h2>
      <div className="grid gap-3 md:grid-cols-3">
        {findings.map((f) => (
          <div
            key={f.id}
            className="flex flex-col rounded-lg border border-line border-t-4 border-t-accent-500 bg-white p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              {isDocumentationGap(f) ? (
                <span className="tabular font-serif text-lg font-semibold text-slate-700">
                  {documentationGapLabel(f.dollar_impact)}
                </span>
              ) : (
                <>
                  <SeverityBadge severity={f.severity} />
                  {Number(f.dollar_impact) > 0 && (
                    <span className="tabular font-serif text-lg font-semibold text-accent-700">
                      {f.engine === "denials" ? "Estimate " : ""}
                      {usd(f.dollar_impact)}
                    </span>
                  )}
                </>
              )}
            </div>
            <div className="mt-2 font-semibold text-ink-heading">{reportWording(f.title)}</div>
            {(f.fix || f.detail) && (
              <p className="mt-1 line-clamp-3 text-sm text-ink-muted">{reportWording(f.fix ?? f.detail ?? "")}</p>
            )}
            <div className="mt-auto pt-3 text-sm font-medium text-brand-700">
              Owner: {TEAM_LABEL[teamOf(f)]}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
