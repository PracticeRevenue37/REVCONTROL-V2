import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { ChecksList, Disclaimer, FindingsTable, Headline, MoneyList, Tile } from "@/components/audit/report-parts";

const T = "Sample Revenue Audit Report | RCM Audit Platform";
const D = "See a full example Tier 1 Revenue Audit for a fictional dermatology practice: denials, underpayments, A/R and coding risk.";

export const Route = createFileRoute("/sample-report")({
  head: () => ({
    meta: [
      { title: T },
      { name: "description", content: D },
      { property: "og:title", content: T },
      { property: "og:description", content: D },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SampleReport,
});

const FINDINGS = [
  { id: "1", title: "Blue Cross denial rate 13.7% vs 5% benchmark", detail: "Blue Cross denies far more claim lines than typical for dermatology.", severity: "high", fix_recommendation: "Review top denial reasons with Blue Cross and fix front-end eligibility checks." },
  { id: "2", title: "Modifier 25 used on 96.6% of E/M visits for one provider", detail: "Compliance risk: usage is far above typical patterns and may draw payer review.", severity: "high", fix_recommendation: "Audit a sample of visits and confirm documentation supports a separate E/M service." },
  { id: "3", title: "132 lines paid below contracted rate", detail: "Payments came in under the fee schedule on several codes.", severity: "medium", dollar_impact: 910, fix_recommendation: "Send underpayment appeals and ask the payer to correct their fee table." },
  { id: "4", title: "21% of A/R older than 90 days", detail: "A large share of open balances is aging past the point where most get collected.", severity: "medium", fix_recommendation: "Work oldest claims first and set weekly follow-up on anything past 60 days." },
  { id: "5", title: "6 duplicate charge lines", detail: "Same patient, date, and code billed more than once.", severity: "medium", fix_recommendation: "Void duplicates and add a duplicate-charge check before claims go out." },
  { id: "6", title: "10 claim lines missing a diagnosis code", detail: "These lines will be denied or delayed without a linked diagnosis.", severity: "low", fix_recommendation: "Require a diagnosis pointer on every line before submission." },
];

const CHECKS = ([
  ["Denial rate by payer", "done"], ["Denial reasons", "done"], ["Underpayments vs contract", "done"], ["A/R aging", "done"],
  ["Days in A/R", "done"], ["Net collection rate", "done"], ["Duplicate charges", "done"], ["Missing diagnosis codes", "done"],
  ["Modifier 25 usage", "done"], ["E/M level distribution", "skipped"], ["Bundling edits", "skipped"], ["Timely filing risk", "skipped"],
] as [string, string][]).map(([name, status], i) => ({
  id: String(i), name, status,
  label: status === "done" ? "Complete" : "Needs more data",
  note: status === "done" ? null : "Upload more reports to run this check.",
}));

function SampleReport() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <div role="note" className="sticky top-0 z-10 border-b border-amber-300 bg-amber-50 px-5 py-3 text-center text-base font-semibold text-amber-900">
        Sample report — fictional practice and data for illustration only.
      </div>
      <main className="mx-auto w-full max-w-5xl px-5 py-10">
        <header className="border-b border-border pb-6">
          <p className="text-base font-medium text-muted-foreground">Maple Grove Dermatology (fictional) · 2 providers</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Tier 1 Revenue Audit</h1>
          <p className="mt-2 text-muted-foreground">Data period: Jan – Dec 2025</p>
        </header>

        <Headline usd={24859} high={1} medium={0} />

        <MoneyList rows={[
          { label: "Recoverable denials", value: "Included" },
          { label: "Underpayments vs contract", value: <span className="text-green-700">$910</span> },
          { label: "Aged A/R", value: "21.2% over 90 days" },
          { label: "Coding & modifier risk", value: <span className="text-red-800">High risk</span> },
        ]} />

        <section className="mt-10 grid gap-4 sm:grid-cols-2">
          <Tile title="Denial rate" level="bad" value="Highest 13.7%" note="Blue Cross · benchmark 5%" />
          <Tile title="Days in A/R" level="fair" value="45.7 days" note="Good under 35, fair 35–50" />
          <Tile title="Net collection rate" level="bad" value="78.9%" note="Target 96%" />
          <Tile title="A/R over 90 days" level="fair" value="21.2%" note="Target under 15%" />
        </section>

        <FindingsTable findings={FINDINGS} />
        <ChecksList jobs={CHECKS} />
        <Disclaimer />

        <div className="mt-12 rounded-lg border border-border p-8 text-center">
          <h2 className="text-2xl font-bold">Want this for your practice?</h2>
          <Link to="/free-audit" className="mt-5 inline-flex items-center justify-center rounded-md bg-primary px-8 py-4 text-lg font-semibold text-primary-foreground hover:bg-primary/90">
            Get your free audit
          </Link>
        </div>
      </main>
    </div>
  );
}
