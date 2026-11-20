import { CheckCircle2 } from "lucide-react";
import { SignupForm } from "./SignupForm";
import { Reveal } from "@/components/effects/reveal";

const FAQ: [string, string][] = [
  [
    "Is it really free?",
    "Yes. The Tier 1 revenue audit is free. We explain the paid options (billing services, coding education, re-audits) only after you see your report.",
  ],
  [
    "What do I need to upload?",
    "Payment detail or 835 remittance files, charge detail or 837P claims, and an A/R aging report by payer. We show export steps for your PM system.",
  ],
  [
    "Is my data safe?",
    "We sign a Business Associate Agreement before any upload. Files are encrypted, access is limited and logged, and data from practices that do not become clients is deleted 90 days after the report.",
  ],
  [
    "How long does it take?",
    "Most reports are ready in about 30 minutes. If our team does a final quality check, it can take up to 1 business day.",
  ],
];

/** Ad landing page (PRD 12.1): headline matching ad copy, short form, trust, FAQ. UTM params are captured by the layout. */
export default function FreeAudit() {
  return (
    <div className="bg-gradient-to-b from-brand-50 to-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-5">
        <div className="md:col-span-2">
          <h1 className="text-3xl leading-tight md:text-4xl">
            Get a free, dollar-quantified revenue audit for your practice
          </h1>
          <p className="mt-4 text-slate-600">
            Find denials you can still appeal, payers that underpay your contract, and coding
            patterns that leave money behind.
          </p>
          <ul className="mt-6 space-y-3 text-sm">
            {[
              "Scored report with dollar estimates",
              "Denials, underpayments, A/R and coding patterns",
              "Exclusion screening for providers and staff",
              "Built for dermatology and hearing-care practices",
              "BAA signed before any upload",
            ].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-brand-700" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-lg md:col-span-3">
          <h2 className="mb-4 text-xl">Start your free audit</h2>
          <SignupForm />
        </div>
      </div>
      <div className="mx-auto max-w-4xl px-4 pb-16">
        <Reveal>
          <h2 className="text-2xl">Questions</h2>
        </Reveal>
        <dl className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {FAQ.map(([q, a]) => (
            <div key={q} className="p-5">
              <dt className="font-semibold">{q}</dt>
              <dd className="mt-1 text-sm text-slate-600">{a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
