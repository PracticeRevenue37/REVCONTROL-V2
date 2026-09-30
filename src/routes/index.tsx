import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";

const TITLE = "Free AI-Assisted Billing & Revenue Audit | RCM Audit Platform";
const DESC = "Upload your practice's billing reports and get a free AI-assisted revenue audit in 30 minutes.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

const steps = [
  { title: "Sign up", body: "Create your free account in under a minute." },
  { title: "Upload billing reports", body: "Export reports from your PM/EHR system and upload them securely." },
  { title: "Get your report in 30 minutes", body: "Receive a clear audit of missed revenue and billing issues." },
];

function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main>
        <section className="mx-auto max-w-4xl px-5 py-16 text-center sm:py-24">
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            Free AI-Assisted Billing &amp; Revenue Audit for Your Practice
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground sm:text-xl">
            Find denied claims, underpayments, and missed charges — without hiring a consultant.
          </p>
          <Link
            to="/free-audit"
            className="mt-10 inline-flex items-center justify-center rounded-md bg-primary px-8 py-4 text-lg font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Get my free audit
          </Link>
          <div className="mt-5">
            <Link to="/sample-report" className="text-lg font-medium text-primary underline underline-offset-4">
              See a sample report
            </Link>
          </div>
        </section>

        <section className="border-t border-border bg-muted/40">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
            <h2 className="text-center text-3xl font-bold sm:text-4xl">How it works</h2>
            <ol className="mt-12 grid gap-6 md:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.title} className="rounded-lg border border-border bg-background p-7">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
                    {i + 1}
                  </div>
                  <h3 className="mt-5 text-xl font-semibold">{s.title}</h3>
                  <p className="mt-2 text-base text-muted-foreground">{s.body}</p>
                </li>
              ))}
            </ol>
            <div className="mt-12 text-center">
              <Link
                to="/free-audit"
                className="inline-flex items-center justify-center rounded-md bg-primary px-8 py-4 text-lg font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Get my free audit
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
