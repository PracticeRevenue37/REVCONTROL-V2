import { ArrowRight, BarChart3, Check, ChevronDown, FileCheck2, FileSearch, Lock, ShieldCheck, Sparkles, UploadCloud, UserCheck } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { LeakCalculator } from "@/components/marketing/LeakCalculator";
import auditDesk from "@/assets/landing-audit.jpg";
import auditTeam from "@/assets/audit-team.jpg";

const features = [
  { icon: FileSearch, title: "Find the gaps in your revenue", text: "Bring denials, underpayments and aged A/R into one clear view of your practice’s billing." },
  { icon: BarChart3, title: "Know where to focus first", text: "Dollar estimates and prioritized findings help your team move from reports to a practical action plan." },
  { icon: ShieldCheck, title: "Safeguards from the start", text: "Sign a Business Associate Agreement before uploading. Access to your practice’s files is limited and logged." },
];
const checks = ["Denials by payer", "Contract underpayments", "A/R aging", "NCCI bundling edits", "E/M coding patterns", "Modifier patterns", "Exclusion screening", "Revenue-cycle workflow"];
const faq = [
  ["Is the revenue audit really free?", "Yes. The Tier 1 revenue audit is free. Paid options are discussed only after you see your report."],
  ["What reports do I need to upload?", "Payment detail or 835 remittance files, charge detail or 837P claims, and an A/R aging report by payer. Export guidance is available for your practice-management system."],
  ["How is my practice’s data protected?", "A Business Associate Agreement is signed before any upload. Files are encrypted and access is limited and logged. Data from practices that do not become clients is deleted 90 days after the report."],
  ["How long does the audit take?", "The report is usually ready within 30 minutes of a complete upload. Findings that require staff review may take longer to release."],
  ["Are the dollar estimates guaranteed recoveries?", "No. The report provides screening findings and estimated opportunities, not guaranteed collections or legal advice. Review the supporting evidence before taking action."],
];

export default function Home() {
  return (
    <div className="landing-page">
      <section className="landing-hero">
        <img src={auditDesk} alt="" aria-hidden="true" width={1536} height={1024} fetchPriority="high" className="landing-hero-image" />
        <div className="landing-hero-content mx-auto max-w-6xl px-5 text-center">
          <div className="landing-eyebrow inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium"><Sparkles className="h-3.5 w-3.5" /> Free revenue cycle audit <ArrowRight className="h-3.5 w-3.5" /></div>
          <h1 className="mx-auto mt-5 max-w-3xl">UControl Billing</h1>
          <p className="landing-hero-heading mx-auto mt-2 max-w-3xl">A clearer view of your practice’s revenue.</p>
          <p className="landing-muted mx-auto mt-5 max-w-xl text-base leading-relaxed">Find what denials, underpayments and coding gaps could be costing you. Turn your billing reports into a dollar-quantified audit and a focused action plan.</p>
          <ul className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-3 text-xs font-medium">
            {[[ShieldCheck, "BAA before upload"], [FileCheck2, "Evidence-based findings"], [Lock, "Encrypted files"]].map(([Icon, text]) => { const I = Icon as typeof Lock; return <li key={text as string} className="flex items-center gap-1.5"><I className="landing-icon h-4 w-4" />{text as string}</li>; })}
          </ul>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <LinkButton to="/free-audit" className="landing-primary min-h-12 px-6">Get your free audit <ArrowRight className="h-4 w-4" /></LinkButton>
            <LinkButton to="/sample-report" variant="secondary" className="landing-secondary min-h-12 px-6">Explore a sample report</LinkButton>
          </div>
          <p className="landing-muted mt-9 text-xs">Your existing reports. One connected view.</p>
          <div className="landing-report-types mx-auto mt-4 grid max-w-3xl grid-cols-2 gap-5 text-sm font-semibold sm:grid-cols-4">
            {[[FileCheck2, "Payment detail"], [UploadCloud, "835 / 837P files"], [BarChart3, "A/R aging"], [FileSearch, "Charge detail"]].map(([Icon, text]) => { const I = Icon as typeof Lock; return <span key={text as string} className="flex items-center justify-center gap-2"><I className="h-5 w-5 shrink-0" />{text as string}</span>; })}
          </div>
        </div>
      </section>

      <section className="landing-section mx-auto max-w-6xl px-5 text-center">
        <span className="landing-eyebrow inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs"><Sparkles className="h-3 w-3" /> A connected approach</span>
        <h2 className="mx-auto mt-4 max-w-xl text-3xl md:text-4xl">One audit. A complete picture<br className="hidden sm:block" /> of your revenue cycle.</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => <article key={title} className="landing-feature"><span className="landing-feature-icon mx-auto"><Icon className="h-6 w-6" /></span><h3 className="mt-6 text-lg">{title}</h3><p className="landing-muted mt-3 text-sm leading-relaxed">{text}</p></article>)}
        </div>
      </section>

      <section className="landing-soft-band">
        <div className="landing-section mx-auto max-w-6xl px-5">
          <div className="text-center"><span className="landing-kicker">THE REPORT</span><h2 className="mx-auto mt-3 max-w-xl text-3xl md:text-4xl">Less searching through spreadsheets.<br className="hidden sm:block" /> More clarity on what comes next.</h2></div>
          <div className="mt-10 grid items-center gap-8 md:grid-cols-2">
            <div className="landing-report-preview"><div className="flex items-center justify-between border-b border-line pb-4"><span className="text-sm font-semibold">RCM &amp; A/R Audit</span><span className="landing-eyebrow rounded-full px-2 py-1 text-xs">Report overview</span></div><div className="mt-6 flex items-start gap-3"><FileCheck2 className="landing-icon h-9 w-9 shrink-0" /><div><h3 className="text-xl">Your practice, your numbers</h3><p className="landing-muted mt-2 text-sm">Findings. Supporting evidence. Next steps.</p></div></div><ul className="mt-6 grid gap-3 sm:grid-cols-2">{checks.map(text => <li key={text} className="flex items-center gap-2 text-sm"><Check className="landing-icon h-4 w-4 shrink-0" />{text}</li>)}</ul><div className="mt-6 border-t border-line pt-4"><LinkButton to="/sample-report" variant="ghost" className="landing-text-link px-0">Open the fictional sample <ArrowRight className="h-4 w-4" /></LinkButton></div></div>
            <div className="max-w-md"><h3 className="text-2xl">The evidence behind every opportunity.</h3><p className="landing-muted mt-4 leading-relaxed">See estimated revenue opportunities alongside payer trends, coding patterns and a prioritized action plan. Share the full report with your team or save a PDF for review.</p><ul className="mt-5 space-y-3 text-sm">{["Scored revenue-cycle overview", "Dollar estimates with supporting findings", "A practical plan for your team"].map(t => <li key={t} className="flex gap-2"><Check className="landing-icon h-4 w-4 shrink-0" />{t}</li>)}</ul><LinkButton to="/free-audit" className="landing-primary mt-6">Start my free audit <ArrowRight className="h-4 w-4" /></LinkButton></div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="landing-section mx-auto max-w-6xl scroll-mt-24 px-5">
        <div className="text-center"><span className="landing-kicker">HOW IT WORKS</span><h2 className="mt-3 text-3xl md:text-4xl">From billing reports to a clear plan.</h2></div>
        <div className="mt-10 grid gap-8 md:grid-cols-3">{[[UserCheck, "01", "Set up your practice", "Create your account, add your practice details and sign your BAA before sharing any files."], [UploadCloud, "02", "Upload your reports", "Follow the export guidance for your system and upload payment, charge and A/R aging reports."], [BarChart3, "03", "Review your audit", "See your scored report, estimated opportunities and prioritized findings. Review evidence with your team."]].map(([Icon, n, title, text]) => { const I = Icon as typeof Lock; return <div key={n as string} className="landing-step"><div className="flex items-center justify-between"><I className="landing-icon h-6 w-6" /><span className="landing-step-number font-serif text-3xl">{n as string}</span></div><h3 className="mt-5 text-xl">{title as string}</h3><p className="landing-muted mt-3 text-sm leading-relaxed">{text as string}</p></div>; })}</div>
      </section>

      <section className="landing-soft-band"><div className="landing-section mx-auto grid max-w-6xl items-center gap-10 px-5 md:grid-cols-2"><div><span className="landing-kicker">A CLOSER LOOK</span><h2 className="mt-3 text-3xl md:text-4xl">Put a number on<br />the missed opportunities.</h2><p className="landing-muted mt-5 max-w-md leading-relaxed">Start with an illustrative estimate. Your free audit goes further, using your own billing reports to identify the patterns behind the numbers.</p><img src={auditTeam} alt="Practice administrators reviewing billing reports together" width={1600} height={800} loading="lazy" className="mt-7 aspect-[2/1] w-full rounded-md object-cover" /></div><LeakCalculator /></div></section>

      <section className="landing-section mx-auto grid max-w-6xl gap-8 px-5 md:grid-cols-[1fr_1.4fr]"><div><span className="landing-kicker">COMMON QUESTIONS</span><h2 className="mt-3 text-3xl md:text-4xl">A little clarity,<br />before you begin.</h2><p className="landing-muted mt-4 max-w-xs text-sm leading-relaxed">What to expect from your first revenue cycle audit.</p></div><div className="landing-faq">{faq.map(([q, a]) => <details key={q} className="border-b border-line py-5"><summary className="flex list-none items-center justify-between gap-4 text-sm font-semibold">{q}<ChevronDown className="h-4 w-4 shrink-0" /></summary><p className="landing-muted mt-3 pr-6 text-sm leading-relaxed">{a}</p></details>)}</div></section>

      <section className="landing-closing"><div className="mx-auto max-w-3xl px-5 py-16 text-center"><span className="landing-closing-label text-xs font-semibold uppercase">YOUR NEXT STEP</span><h2 className="mt-4 text-3xl md:text-4xl">Start with a clearer picture.</h2><p className="mt-4 text-sm">A free audit. Your real billing reports. A focused action plan.</p><LinkButton to="/free-audit" className="landing-primary mt-7 min-h-12 px-6">Get your free audit <ArrowRight className="h-4 w-4" /></LinkButton></div>
        <div className="landing-wordmark" aria-hidden="true">UCONTROL BILLING</div>
      </section>
    </div>
  );
}
