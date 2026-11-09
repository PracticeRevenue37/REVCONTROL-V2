import type { ReactNode } from "react";
import { BRAND_NAME } from "@/lib/constants";
import { Section } from "./common";

const SERVICES: [string, string][] = [
  [
    "Compliance look-back",
    "Review the high-risk findings first, correct claims and document every decision before routine collection work.",
  ],
  [
    "Charge capture",
    "Bill missed services oldest-first and reconcile the schedule to billed claims every day.",
  ],
  [
    "Payment posting",
    "ERA/EFT enrollment and auto-posting, so paid claims leave A/R the week they pay.",
  ],
  [
    "Denial management",
    "Root-cause every denial, fix the rule upstream and appeal what is still inside the window.",
  ],
  [
    "Eligibility and authorization",
    "Plan, benefits, authorization and referral checked before every visit.",
  ],
  [
    "Reporting",
    "Monthly scorecard with denial rate, days in A/R, net collection and A/R over 90 against the targets.",
  ],
];

/** Closing page: how the company would take this on, with the call to action. */
export function Approach({ cta }: { cta?: ReactNode }) {
  return (
    <Section
      title={`How ${BRAND_NAME} would take this on`}
      subtitle="Compliance first, then the unbilled and unposted backlog, then recoverable A/R with payer-specific appeal packets."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SERVICES.map(([t, d]) => (
          <div key={t} className="report-section rounded-lg border border-slate-200 p-4">
            <div className="font-serif font-semibold text-brand-800">{t}</div>
            <p className="mt-1 text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </div>
      {cta && (
        <div className="no-print mt-6 rounded-lg bg-brand-800 p-6 text-white">
          <p className="mb-3 font-serif text-xl">Walk through this report with our team</p>
          {cta}
        </div>
      )}
    </Section>
  );
}
