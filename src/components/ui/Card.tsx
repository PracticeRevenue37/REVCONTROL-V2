import type { ReactNode } from "react";
import { MetricInfo } from "./MetricInfo";

export function Card({ title, actions, children, className = "", subtitle }:
  { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`ui-card ${className}`}>
      {(title || actions) && (
        <header className="ui-card-header grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-base">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
          </div>
          {actions && <div className="ui-card-actions flex min-w-0 flex-wrap items-center justify-end gap-2">{actions}</div>}
        </header>
      )}
      <div className="ui-card-body">{children}</div>
    </section>
  );
}

import { ShowMeHow } from "@/components/tour/TourProvider";

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 no-print"><ShowMeHow />{actions}</div>
    </div>
  );
}

export function Stat({ label, value, hint, tone = "default" }:
  { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: "default" | "good" | "warn" | "bad" | "money" }) {
  const color = { default: "text-slate-900", good: "text-emerald-700", warn: "text-amber-700", bad: "text-red-700", money: "text-emerald-700" }[tone];
  return (
    <div className="ui-stat rounded-lg border border-line bg-background p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">{label}{hint && typeof hint === "string" && <MetricInfo text={hint} />}</div>
      <div className={`mt-1 text-2xl font-semibold ${color}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}
