import { useRef, useState } from "react";
import { ArrowRight, Check, Plus, FileSignature, LockKeyhole, Users, Trash2 } from "lucide-react";
import { Button, LinkButton, Modal } from "@/components/ui";
import { LeakCalculator } from "@/components/marketing/LeakCalculator";
import { HomeHero } from "@/components/marketing/HomeHero";
import { HowItWorksTimeline } from "@/components/marketing/HowItWorksTimeline";
import { MeshDrift } from "@/components/marketing/MeshDrift";
import { useHomeMotion } from "@/components/marketing/useMotion";
import { HyperText } from "@/components/ui/hyper-text";
import auditTeam from "@/assets/audit-team.jpg";

const checks = [
  "Denials by payer",
  "Contract underpayments",
  "A/R aging",
  "NCCI bundling edits",
  "E/M coding patterns",
  "Modifier patterns",
  "Exclusion screening",
  "Revenue-cycle workflow",
];
const stats: [number, string, string][] = [
  [12, "", "Audit checks per run"],
  [30, " min", "Typical report time (up to 1 business day with QA)"],
  [90, " days", "Non-client data deleted after"],
  [2, "", "Specialty rule packs: Dermatology & Audiology"],
];
const services = [
  [
    "Denials you can still appeal",
    "See denied claims grouped by payer and reason, with what is still inside the appeal window.",
  ],
  [
    "Contract underpayments",
    "Compare what payers paid against your expected rates and spot recurring shortfalls.",
  ],
  ["Aged A/R", "Know which insurance balances are drifting past 60, 90 and 120 days."],
  [
    "Coding & bundling patterns",
    "NCCI edits, E/M distribution and modifier use checked against benchmarks.",
  ],
  ["Exclusion screening", "Providers and staff screened against OIG and SAM.gov."],
  [
    "Chart-level review",
    "Certified coders review a sample of encounters for a second, deeper look.",
  ],
];
const steps: string[][] = [
  [
    "Sign the BAA",
    "Create your account and sign your Business Associate Agreement before any upload.",
  ],
  [
    "Upload your billing reports",
    "Share your 837P/835 files and A/R aging report using your system’s export guidance.",
  ],
  ["Rule-based audit runs", "Most audits take about 30 minutes; final QA can take up to 1 business day."],
  ["Get your report and action plan", "Prioritized findings, with optional chart-level review by certified coders."],
];
const faq = [
  [
    "Is the revenue audit really free?",
    "Yes. The Tier 1 revenue audit is free. Paid options are discussed only after you see your report.",
  ],
  [
    "What reports do I need to upload?",
    "Payment detail or 835 remittance files, charge detail or 837P claims, and an A/R aging report by payer. Export guidance is available for your practice-management system.",
  ],
  [
    "How is my practice’s data protected?",
    "A Business Associate Agreement is signed before any upload. Files are encrypted and access is limited and logged. Data from practices that do not become clients is deleted 90 days after the report.",
  ],
  [
    "How long does the audit take?",
    "Most reports are ready in about 30 minutes. If our team does a final quality check, it can take up to 1 business day.",
  ],
  [
    "Are the dollar estimates guaranteed recoveries?",
    "No. The report provides screening findings and estimated opportunities, not guaranteed collections or legal advice.",
  ],
];

export default function Home() {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<number | null>(0);
  const [detail, setDetail] = useState<number | null>(null);
  useHomeMotion(root);
  return (
    <div ref={root} className="revlens-home">
      <div className="uh-progress" aria-hidden="true" />
      <HomeHero />

      <section id="home-next" className="uh-strip" aria-label="What the audit checks">
        <p className="uh-eyebrow">[ What we check ]</p>
        <div className="uh-marquee">
          <div className="uh-marquee-track">
            {[...checks, ...checks].map((c, i) => (
              <span key={i} aria-hidden={i >= checks.length}>
                {c}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="uh-sec uh-cream">
        <div className="uh-wrap uh-intro">
          <div><p className="uh-eyebrow">[ A complete picture ]</p><h2 className="uh-h2" data-reveal>
            One audit. A complete picture of your revenue cycle.
          </h2></div>
          <p data-reveal>
            <HyperText text="Bring denials, underpayments and aged A/R into one clear view, with dollar estimates that show where your team should focus first." />
          </p>
        </div>
        <dl className="uh-wrap uh-stats" data-stagger>
          {stats.map(([n, s, l]) => (
            <div key={l}>
              <dt className="uh-stat" data-count={n} data-suffix={s}>
                {n}
                {s}
              </dt>
              <dd>{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="uh-sec">
        <MeshDrift />
        <div className="uh-wrap">
          <p className="uh-eyebrow" data-reveal>
            [ The audit ]
          </p>
          <h2 className="uh-h2" data-reveal>
            Where the money goes missing
          </h2>
          <div className="uh-cards" data-stagger>
            {services.map(([t, d], i) => (
              <Button key={t} variant="ghost" className="uh-card" onClick={() => setDetail(i)}>
                <span className="uh-num">{String(i + 1).padStart(2, "0")}</span>
                <h3>{t}</h3>
                <p>
                  <HyperText text={d} />
                </p>
                <ArrowRight className="uh-arrow uh-card-arrow" />
              </Button>
            ))}
          </div>
        </div>
      </section>

      <section id="sample-report" className="uh-sec uh-cream scroll-mt-24">
        <div className="uh-wrap uh-split">
          <figure className="uh-work" data-reveal>
            <img
              src={auditTeam}
              alt="Practice administrators reviewing billing reports together"
              width={1600}
              height={800}
              loading="lazy"
            />
          </figure>
          <div data-reveal>
            <p className="uh-eyebrow">[ The report ]</p>
            <h2 className="uh-h2">The evidence behind every opportunity</h2>
            <ul className="uh-checks">
              {[
                "Scored revenue-cycle overview",
                "Dollar estimates with supporting findings",
                "A practical plan for your team",
              ].map((t) => (
                <li key={t}>
                  <Check className="h-4 w-4" />
                  {t}
                </li>
              ))}
            </ul>
            <div className="uh-tags">
              {["Fictional data", "Hearing care", "23 pages"].map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            <LinkButton to="/sample-report/hearing" className="uh-btn uh-btn-ink mt-6">
              View sample report <ArrowRight className="uh-arrow" />
            </LinkButton>
          </div>
        </div>
      </section>

      <HowItWorksTimeline steps={steps} />

      <section className="uh-sec uh-cream">
        <div className="uh-wrap uh-split">
          <div data-reveal>
            <p className="uh-eyebrow">[ A closer look ]</p>
            <h2 className="uh-h2 calculator-heading">Put a number on the <span>missed opportunities</span></h2>
            <p className="uh-body">
              <HyperText text="Start with an illustrative estimate. Your free audit goes further, using your own billing reports." />
            </p>
          </div>
          <div data-reveal>
            <LeakCalculator />
          </div>
        </div>
      </section>

      <section id="security" className="uh-sec home-security scroll-mt-24" aria-labelledby="home-security-title">
        <div className="uh-wrap">
          <p className="uh-eyebrow" data-reveal>[ Security ]</p>
          <h2 id="home-security-title" className="uh-h2" data-reveal>Your data, handled with care</h2>
          <div className="uh-cards security-cards" data-stagger>
            {([
              [FileSignature, "BAA signed before any upload"],
              [LockKeyhole, "Encrypted in transit and at rest"],
              [Users, "Access limited to your audit team"],
              [Trash2, "Non-client data deleted after 90 days"],
            ] as const).map(([Icon, title]) => <article key={title} className="uh-card"><Icon size={24} aria-hidden="true" /><h3>{title}</h3></article>)}
          </div>
        </div>
      </section>

      <section id="faq" className="uh-sec scroll-mt-24">
        <MeshDrift />
        <div className="uh-wrap uh-split">
          <div data-reveal>
            <p className="uh-eyebrow">[ Common questions ]</p>
            <h2 className="uh-h2">A little clarity before you begin</h2>
          </div>
          <div className="uh-faq">
            {faq.map(([q, a], i) => {
              const on = open === i;
              return (
                <div key={q} className={`uh-faq-item ${on ? "open" : ""}`}>
                  <Button variant="ghost"
                    id={`fq-${i}`}
                    aria-expanded={on}
                    aria-controls={`fa-${i}`}
                    onClick={() => setOpen(on ? null : i)}
                  >
                    {q}
                    <Plus className="uh-plus" />
                  </Button>
                  <div
                    id={`fa-${i}`}
                    role="region"
                    aria-labelledby={`fq-${i}`}
                    className="uh-faq-a"
                    inert={!on}
                  >
                    <div>
                      <p>
                        <HyperText text={a} />
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="uh-closing">
        <div className="uh-wrap" data-reveal>
          <p className="uh-eyebrow">[ Your next step ]</p>
          <h2 className="uh-h2">Start with a clearer picture</h2>
          <p className="uh-body">
            <HyperText text="A free audit. Your real billing reports. A focused action plan." />
          </p>
          <LinkButton to="/free-audit" className="uh-btn uh-btn-cream mt-8">
            Get your free audit <ArrowRight className="uh-arrow" />
          </LinkButton>
        </div>
      </section>
      <Modal open={detail !== null} onClose={() => setDetail(null)} title={detail === null ? "" : services[detail]?.[0]}>
        <div className="public-detail"><p>{detail === null ? "" : services[detail]?.[1]}</p><LinkButton to="/sample-report/hearing" className="mt-6">View sample report <ArrowRight size={14} /></LinkButton></div>
      </Modal>
    </div>
  );
}
