import { ArrowRight, ClipboardCheck, FileCheck2, FileSearch, LockKeyhole, ShieldCheck, UploadCloud, Users } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { sampleHeroPreview as preview } from "@/lib/sample-hero-preview";

const safeguards = [
  { icon: FileCheck2, label: "Signed BAA before any upload", detail: "Your practice signs the Business Associate Agreement before files can be uploaded." },
  { icon: LockKeyhole, label: "Encrypted PHI", detail: "Protected health information is encrypted in transit and at rest." },
  { icon: Users, label: "Role-based access", detail: "Access is limited by role and practice membership." },
  { icon: ClipboardCheck, label: "Every PHI view logged", detail: "Access to protected health information is recorded in the audit log." },
];

export function HomeHero() {
  return <>
    <section className="landing-hero home-hero" aria-labelledby="home-hero-title">
      <div className="home-hero-grid mx-auto max-w-6xl px-5">
        <div className="home-hero-copy">
          <span className="home-hero-eyebrow"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />For dermatology &amp; hearing-care practices</span>
          <h1 id="home-hero-title">Find the revenue your claims are leaving behind</h1>
          <p className="landing-muted home-hero-subhead">A rule-based audit of your 837P/835 data, findings in days, and chart-level review by certified coders.</p>
          <div className="home-hero-actions">
            <LinkButton to="/free-audit" className="landing-primary min-h-12 px-5">Start free audit <ArrowRight className="h-4 w-4" aria-hidden="true" /></LinkButton>
            <LinkButton to="/sample-report/hearing" variant="secondary" className="landing-secondary min-h-12 px-5">View sample report <FileSearch className="h-4 w-4" aria-hidden="true" /></LinkButton>
          </div>
          <TooltipProvider delayDuration={150}>
            <ul className="home-hero-trust" aria-label="Data safeguards">
              {safeguards.map(({ icon: Icon, label, detail }) => <li key={label}>
                <Tooltip><TooltipTrigger asChild><a href="/security" className="home-hero-trust-link"><Icon className="h-4 w-4 shrink-0" aria-hidden="true" /><span>{label}</span></a></TooltipTrigger>
                  <TooltipContent className="home-hero-tooltip" side="bottom">{detail} <span className="block mt-1 font-semibold">View security details</span></TooltipContent>
                </Tooltip>
              </li>)}
            </ul>
          </TooltipProvider>
        </div>
        <article className="home-sample-preview" aria-label="Fictional Harborlight sample report preview">
          <header className="home-sample-header"><span className="home-sample-author"><FileCheck2 className="h-4 w-4" aria-hidden="true" />{preview.author}</span><span className="home-sample-label">{preview.label}</span></header>
          <div className="home-sample-title"><p className="landing-muted text-xs">REVENUE CYCLE &amp; A/R AUDIT</p><h2>{preview.practice}</h2></div>
          <div className="home-sample-score"><div><span className="text-sm font-medium">Practice score</span><p className="landing-muted text-xs mt-1">{preview.score?.extra?.[0]}</p></div><p><strong>{preview.score?.value}</strong><span className="landing-muted"> /100</span></p></div>
          <h3 className="home-sample-section-title">Top findings</h3>
          <ol className="home-sample-findings">{preview.findings.map(finding => <li key={finding.number}><span className="home-sample-finding-number">{finding.number}</span><span>{finding.value}</span></li>)}</ol>
          <div className="home-sample-ar-heading"><h3 className="home-sample-section-title">Insurance A/R</h3><strong>{preview.arTotal}</strong></div>
          <div className="home-sample-ar-bar" aria-hidden="true">{preview.ar.map((bucket, index) => <span key={bucket.label} className={`home-sample-bucket home-sample-bucket-${index}`} style={{ flexGrow: bucket.value ?? 0 }} />)}</div>
          <ul className="home-sample-ar-legend">{preview.ar.map((bucket, index) => <li key={bucket.label}><span className={`home-sample-bucket home-sample-bucket-${index}`} aria-hidden="true" /><span>{bucket.label}</span><strong>{bucket.text}</strong></li>)}</ul>
          <p className="landing-muted home-sample-footnote">Fictional data · Not a recovery guarantee</p>
        </article>
      </div>
    </section>
    <section className="home-hero-process" aria-label="Free audit steps"><ol className="mx-auto max-w-6xl px-5">{[{ icon: FileCheck2, text: "Sign BAA" }, { icon: UploadCloud, text: "Upload claims" }, { icon: FileSearch, text: "Get report" }].map(({ icon: Icon, text }, index) => <li key={text}><span className="home-process-step"><Icon className="h-5 w-5" aria-hidden="true" /><span>{text}</span></span>{index < 2 && <ArrowRight className="home-process-arrow h-4 w-4" aria-hidden="true" />}</li>)}</ol></section>
  </>;
}