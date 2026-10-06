import { useId } from "react";
import { num } from "@/lib/format";

const stages = [
  ["signed_up", "Signed up"], ["baa_signed", "BAA signed"],
  ["data_uploaded", "Data uploaded"], ["report_delivered", "Report delivered"],
  ["call_booked", "Call booked"], ["tier2", "Tier 2"],
] as const;

export function FunnelOverview({ funnel }: { funnel: Record<string, number> }) {
  const id = useId().replace(/:/g, "");
  const values = stages.map(([key]) => funnel[key] ?? 0);
  const max = Math.max(1, ...values);
  const signups = values[0] ?? 0;
  const points = values.map((value, index) => ({ x: 8 + index * 48.8, y: 84 - value / max * 66 }));
  const line = points.map((point, index) => `${index ? "L" : "M"} ${point.x} ${point.y}`).join(" ");
  return (
    <section className="funnel-overview" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="funnel-heading">Funnel</h2>
      <div className="funnel-metrics">
        {stages.map(([key, label], index) => {
          const point = points[index];
          if (!point) return null;
          const count = values[index] ?? 0;
          const fillId = `${id}-fill-${index}`;
          return (
            <article key={key} className={`funnel-metric funnel-tone-${index % 3}`}>
              <div className="funnel-number-row">
                <strong>{num(count)}</strong>
                <span className="funnel-share">{signups > 0 ? `${Math.round(count / signups * 100)}% of signups` : "No signups yet"}</span>
              </div>
              <h3>{label}</h3>
              <svg viewBox="0 0 260 100" className="funnel-sparkline" role="img" aria-label={`${label}: ${count} practices. Funnel counts: ${stages.map(([, name], i) => `${name} ${values[i]}`).join(", ")}`}>
                <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity="0.22" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
                <path d={`${line} L 252 100 L 8 100 Z`} fill={`url(#${fillId})`} />
                <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={point.x} cy={point.y} r="4" fill="currentColor" />
              </svg>
            </article>
          );
        })}
      </div>
    </section>
  );
}