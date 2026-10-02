import type { ReactNode } from "react";
import type { ReportPayload } from "@/types";
import { SeverityBadge } from "@/components/ui";
import { BUCKET_LABEL, usd } from "@/lib/format";
import { KpiTiles } from "./KpiTiles";
import { Cover } from "./Cover";
import { Section } from "./common";

/** Executive summary = page 1 of the PDF (PRD 11.1). */
export function Summary({ p, cta }: { p: ReportPayload; cta?: ReactNode }) {
  const top5 = (p.findings ?? []).slice(0, 5);
  const buckets = Object.entries(p.headline.buckets ?? {}).filter(([, v]) => Number(v) > 0);
  return (
    <div>
      <Cover p={p} />
      {p.meta.data_warning && <p className="mb-4 text-sm text-amber-700">{p.meta.data_warning}</p>}
      {p.kpis?.length > 0 && <div className="report-section mb-8"><KpiTiles kpis={p.kpis} /></div>}

      {p.narrative && (
        <Section title="The bottom line">
          <div className="space-y-3 text-slate-700">{p.narrative.paragraphs.map((t, i) => <p key={i}>{t}</p>)}</div>
        </Section>
      )}

      {buckets.length > 0 && (
        <Section title="Where the money is">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {buckets.map(([k, v]) => (
              <div key={k} className="rounded-md border border-slate-200 p-3">
                <div className="text-xs text-slate-500">{BUCKET_LABEL[k] ?? k}</div>
                <div className="font-serif text-xl font-semibold text-brand-800">{usd(v)}</div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Top priorities">
        <ol className="divide-y divide-slate-100 rounded-md border border-slate-200">
          {top5.map((f, i) => (
            <li key={f.id} className="flex items-start justify-between gap-4 px-4 py-3">
              <div className="flex gap-3"><span className="font-serif font-semibold text-brand-800">{i + 1}</span>
                <div><div className="font-medium text-slate-800">{f.title}</div>{f.fix && <div className="text-sm text-slate-500">Fix: {f.fix}</div>}</div></div>
              <div className="flex flex-none items-center gap-2">
                <SeverityBadge severity={f.severity} />
                {Number(f.dollar_impact) > 0 && <span className="font-semibold text-brand-800">{usd(f.dollar_impact)}</span>}
              </div>
            </li>
          ))}
        </ol>
      </Section>

      {p.narrative?.next_steps?.length ? (
        <Section title="Recommended next steps">
          <ol className="list-decimal space-y-1 pl-6 text-slate-700">{p.narrative.next_steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </Section>
      ) : null}
      {cta && <div className="no-print mb-8">{cta}</div>}
      <Disclaimer text={p.disclaimer} />
    </div>
  );
}

export function Disclaimer({ text }: { text: string }) {
  return <p className="report-section rounded-md bg-slate-100 p-4 text-xs leading-relaxed text-slate-600"><strong>Disclaimer. </strong>{text}</p>;
}
