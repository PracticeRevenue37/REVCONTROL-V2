import { headlineTotal } from "@/lib/headline";
import type { ReportPayload } from "@/types";
import revlensLogo from "@/assets/revlens-logo.png.asset.json";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/constants";
import { date, usd } from "@/lib/format";
import { practiceScore } from "@/lib/insights";

const REF_LABEL: Record<string, string> = {
  ncci_ptp: "CMS NCCI PTP edits",
  ncci_mue: "CMS NCCI MUE limits",
  mpfs: "Medicare physician fee schedule",
  icd10: "ICD-10-CM code set",
  leie: "OIG LEIE exclusion list",
};

/** "CMS peer distribution (YYYY)" with the year taken from the benchmark dataset version. */
export const emPeerLabel = (version?: string | null) => {
  const y = version?.match(/\b(?:19|20)\d{2}\b/)?.[0];
  return y ? `CMS peer distribution (${y})` : "CMS peer distribution";
};

/** Report cover: brand band, four headline numbers, scope and standard applied (page 1 of the PDF). */
export function Cover({ p }: { p: ReportPayload }) {
  const tier2 = p.meta.tier === 2;
  const score = practiceScore(p);
  const ar90 = p.kpis?.find((k) => k.key === "ar_over_90");
  const den = p.kpis?.find((k) => k.key === "denial_rate");
  const comp = Object.values(p.headline?.compliance ?? {}).reduce((s, n) => s + Number(n || 0), 0);
  const refs = Object.entries(p.meta.ref_versions ?? {})
    .filter(([, v]) => v)
    .map(([k, v]) => (k === "em_benchmarks" ? emPeerLabel(v) : (REF_LABEL[k] ?? k)));
  const stats: { value: string; label: string; tone: "navy" | "accent" }[] = tier2
    ? [
        { value: usd(headlineTotal(p.headline)), label: p.headline.label, tone: "navy" },
        {
          value: `${p.tier2?.accuracy_pct ?? "-"}%`,
          label: "Coding accuracy in the sample",
          tone: (p.tier2?.accuracy_pct ?? 100) < 90 ? "accent" : "navy",
        },
        {
          value: String(p.tier2?.encounters_sampled ?? "-"),
          label: "Encounters reviewed by a certified coder",
          tone: "navy",
        },
        { value: String(comp), label: "Documentation risk items", tone: comp ? "accent" : "navy" },
      ]
    : [
        {
          value: usd(headlineTotal(p.headline)),
          label: "Estimated annual revenue opportunity",
          tone: "navy",
        },
        den?.value !== null && den
          ? {
              value: `${den.value}%`,
              label: "Highest payer denial rate (target under 5%)",
              tone: den.status === "good" ? "navy" : "accent",
            }
          : {
              value: ar90?.value !== null && ar90 ? `${ar90.value}%` : "-",
              label: "of A/R over 90 days",
              tone: "accent",
            },
        {
          value: String(comp),
          label: "Compliance risk items (not in the dollar figure)",
          tone: comp ? "accent" : "navy",
        },
        {
          value: score.total === null ? "-" : `${score.total}/100`,
          label: "Practice score (target 85+)",
          tone: (score.total ?? 0) < 85 ? "accent" : "navy",
        },
      ];
  return (
    <div className="report-section mb-8 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="bg-brand-800 px-6 py-8 text-white sm:px-10 sm:py-10">
        <div className="flex items-center gap-3">
          <img src={revlensLogo.url} alt="REVLENS" className="h-7 w-auto" />

          <div className="leading-tight">
            <div className="font-semibold">{BRAND_NAME}</div>
            <div className="text-xs text-brand-100">{BRAND_TAGLINE}</div>
          </div>
        </div>
        <div className="mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-brand-200">
          Practice audit report
        </div>
        <h1 className="mt-2 font-serif text-3xl text-white sm:text-5xl">
          {tier2 ? "Documentation & Coding Audit" : "Revenue Cycle & A/R Audit"}
        </h1>
        <p className="mt-3 text-lg text-brand-100">
          {p.meta.practice}
          {p.meta.specialty ? ` · ${p.meta.specialty}` : ""}
        </p>
      </div>
      <div className="grid gap-4 p-6 sm:grid-cols-2 sm:px-10 lg:grid-cols-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className={`rounded-lg border border-slate-200 border-t-4 p-4 ${s.tone === "accent" ? "border-t-accent-600" : "border-t-brand-800"}`}
          >
            <div
              className={`font-serif text-3xl font-bold ${s.tone === "accent" ? "text-accent-600" : "text-brand-800"}`}
            >
              {s.value}
            </div>
            <div className="mt-1 text-sm text-slate-600">{s.label}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-6 px-6 pb-8 text-sm sm:grid-cols-2 sm:px-10">
        <div>
          <div className="eyebrow">Scope</div>
          <p className="mt-1 text-slate-700">
            Claims, remittances and A/R from {date(p.meta.period_start)} to{" "}
            {date(p.meta.period_end)}, all providers
            {tier2
              ? `, plus a random sample of ${p.tier2?.encounters_sampled ?? ""} chart notes reviewed by AI and a certified coder`
              : ""}
            .
          </p>
        </div>
        <div>
          <div className="eyebrow">Standard applied</div>
          <p className="mt-1 text-slate-700">
            Every claim line checked by rules in code against{" "}
            {refs.length ? refs.join(", ") : "CMS and payer rules"} and the practice's own payer
            contracts.
          </p>
        </div>
        <div>
          <div className="eyebrow">Prepared by</div>
          <p className="mt-1 text-slate-700">UControl Billing</p>
        </div>
        <div>
          <div className="eyebrow">Date</div>
          <p className="mt-1 text-slate-700">{date(p.meta.generated_at?.slice(0, 10))}</p>
        </div>
      </div>
    </div>
  );
}
