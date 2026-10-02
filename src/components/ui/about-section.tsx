import { ArrowRight, FileSearch, ShieldCheck } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import auditTeam from "@/assets/audit-team.jpg";

/** Editorial section adapted from the supplied About layout to the audit product. */
export default function AboutSection() {
  return (
    <section className="border-y border-line bg-slate-50 py-14 md:py-20" aria-labelledby="about-audit-title">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-5 flex items-center justify-between gap-4 text-sm font-semibold uppercase text-ink-muted">
          <span className="flex items-center gap-2"><FileSearch className="h-5 w-5 text-brand-700" aria-hidden="true" /> A closer look at your revenue</span>
          <span className="hidden text-brand-700 sm:inline">RCM &amp; A/R audit</span>
        </div>
        <div className="overflow-hidden rounded-md">
          <img src={auditTeam} alt="Practice administrators reviewing billing reports together" loading="lazy" width={1600} height={800} className="aspect-[16/8] w-full object-cover" />
        </div>
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-7 text-sm text-ink-muted">
          <span className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-brand-700" aria-hidden="true" /> BAA signed before any upload</span>
          <span>Reports reviewed for denials, underpayments and aged A/R</span>
        </div>
        <div className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
          <div className="md:col-span-2">
            <h2 id="about-audit-title" className="max-w-2xl text-3xl md:text-4xl">A clearer picture of what your practice could recover.</h2>
            <div className="mt-6 grid gap-5 text-ink-muted sm:grid-cols-2">
              <p>Billing reports can hide patterns that are difficult to spot one claim at a time. The audit brings them together so your team can see where to focus.</p>
              <p>Review estimated opportunities alongside the checks behind them, then share a clear next step with the people who run your revenue cycle.</p>
            </div>
          </div>
          <div className="md:border-l md:border-line md:pl-8">
            <p className="font-semibold text-brand-700">Your practice, your numbers</p>
            <p className="mt-3 text-sm text-ink-muted">See the format before you share your reports.</p>
            <LinkButton to="/sample-report" className="mt-6 gap-3">Explore a sample report <ArrowRight className="h-4 w-4" aria-hidden="true" /></LinkButton>
          </div>
        </div>
      </div>
    </section>
  );
}