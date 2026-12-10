import type { ReactNode } from "react";

export function Card({
  title,
  actions,
  children,
  className = "",
  subtitle,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`ui-card ${className}`}>
      {(title || actions) && (
        <header className="ui-card-header grid min-w-0 grid-cols-1 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            {title && <h2 className="text-base">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">{actions}</div>}
        </header>
      )}
      <div className="ui-card-body">{children}</div>
    </section>
  );
}

import { ShowMeHow } from "@/components/tour/TourProvider";

export function PageHeader({
  title,
  subtitle,
  actions,
  stacked = false,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  stacked?: boolean;
}) {
  return (
    <div
      className={
        stacked
          ? "ui-page-header mb-6 flex min-w-0 flex-col items-start gap-4"
          : "ui-page-header mb-6 grid min-w-0 grid-cols-1 items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]"
      }
    >
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2 no-print sm:justify-end">
        <ShowMeHow />
        {actions}
      </div>
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "good" | "warn" | "bad" | "money";
}) {
  const color = {
    default: "text-slate-900",
    good: "text-emerald-700",
    warn: "text-amber-700",
    bad: "text-red-700",
    money: "text-emerald-700",
  }[tone];
  return (
    <div className="ui-stat rounded-lg border border-line bg-background p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${color}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}
