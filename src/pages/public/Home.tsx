import { BarChart3, FileCheck2, Lock, ShieldCheck, UploadCloud, UserCheck } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { LeakCalculator } from "@/components/marketing/LeakCalculator";
import { GlassmorphismCta } from "@/components/ui/glassmorphism-cta";
import AboutSection from "@/components/ui/about-section";

export default function Home() {
  return (
    <div>
      <section className="bg-gradient-to-b from-brand-50 to-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">Free revenue cycle audit for medical practices</p>
            <h1 className="mt-3 text-4xl leading-tight md:text-5xl">Find the money your practice is losing to denials, underpayments and coding gaps</h1>
            <p className="mt-4 text-lg text-slate-600">Upload your billing reports and get a scored, dollar-quantified audit report, built for dermatology practices.
              Every calculation is done by rules in code and checked by certified coders.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <LinkButton to="/free-audit" className="px-6 py-3 text-base">Get your free audit</LinkButton>
              <LinkButton to="/sample-report" variant="secondary" className="px-6 py-3 text-base">See a sample report</LinkButton>
              <GlassmorphismCta to="/login?next=%2Fapp%2Fassistant" />
            </div>
          </div>
          <LeakCalculator />
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-10 md:px-6">
          <ul className="grid grid-cols-2 gap-3 text-sm font-medium text-brand-800 md:grid-cols-4">
            {([[ShieldCheck, "HIPAA safeguards"], [FileCheck2, "BAA signed before upload"], [Lock, "Encrypted"], [UserCheck, "Certified coders"]] as const).map(([I, t]) => (
              <li key={t} className="ui-trust-pill flex min-h-11 select-none items-center gap-2 rounded-md border border-line bg-white px-3 py-2"><I className="h-5 w-5 flex-none" />{t}</li>))}
          </ul>
        </div>
      </section>

      <AboutSection />

      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-3xl">How it works</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[[UserCheck, "1. Sign up and sign the BAA", "Create your account, add your providers and sign a Business Associate Agreement. Uploads stay locked until it is signed."],
            [UploadCloud, "2. Upload your reports", "Export payment, charge and A/R aging reports (CSV, Excel, 835 or 837P) from your PM system. We guide you step by step."],
            [BarChart3, "3. Get your scored report", "Denials, underpayments, A/R, NCCI edits, E/M patterns, modifiers, exclusion screening and workflow, with dollar estimates."]]
            .map(([Icon, t, d]) => {
              const I = Icon as typeof UserCheck;
              return (
                <div key={t as string} className="rounded-lg border border-slate-200 p-6">
                  <I className="h-8 w-8 text-brand-700" />
                  <h3 className="mt-4 text-lg">{t as string}</h3>
                  <p className="mt-2 text-sm text-slate-600">{d as string}</p>
                </div>
              );
            })}
        </div>
      </section>

      <section className="bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-3xl">What the audit checks</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {["Denials by payer and preventable reasons", "Underpayments vs your contracts", "Days in A/R and aging", "NCCI bundling and unit edits",
              "E/M levels vs specialty benchmarks", "Modifier 25 and 59 patterns", "OIG / SAM exclusion screening", "Enrollment, credentialing and front-desk workflow"]
              .map((t) => <div key={t} className="flex items-start gap-2 rounded-md bg-white p-4 text-sm shadow-sm"><FileCheck2 className="h-4 w-4 flex-none text-brand-700" />{t}</div>)}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="grid gap-6 md:grid-cols-3">
          {[[ShieldCheck, "BAA before any upload", "We act as your business associate under HIPAA from the first file."],
            [Lock, "Encrypted, access-logged", "Encryption in transit and at rest, patient identifiers field-encrypted, every access logged."],
            [UserCheck, "Certified coders verify", "AI assists; a certified coder signs off on every chart-level finding."]]
            .map(([Icon, t, d]) => {
              const I = Icon as typeof Lock;
              return <div key={t as string} className="flex gap-3"><I className="h-6 w-6 flex-none text-brand-700" /><div><div className="font-semibold">{t as string}</div><div className="text-sm text-slate-600">{d as string}</div></div></div>;
            })}
        </div>
        <div className="mt-12 rounded-xl bg-brand-800 p-10 text-center text-white">
          <h2 className="text-3xl text-white">See what you're leaving on the table</h2>
          <p className="mt-2 text-brand-100">Free. About 30 minutes after your reports are uploaded.</p>
          <LinkButton to="/free-audit" variant="secondary" className="mt-6 px-6 py-3 text-base">Get your free audit</LinkButton>
        </div>
      </section>
    </div>
  );
}
