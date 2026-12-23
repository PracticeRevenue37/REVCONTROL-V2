import type { ReportPayload, Scorecard } from "@/types";
import { Badge, SeverityBadge } from "@/components/ui";
import { pct, usd, usdCents } from "@/lib/format";
import { Section } from "./common";
import { reportWording } from "@/lib/report-wording";
import { providerIssueTitle } from "@/lib/report-finding-groups";
import { codingCheckCounts } from "@/lib/documentation-report";

const BAND: Record<string, "green" | "amber" | "red"> = {
  Pass: "green",
  "Needs improvement": "amber",
  "Focused review recommended": "red",
};

function Card({ s, tier }: { s: Scorecard; tier: number }) {
  const em = Array.isArray(s.em_distribution) ? s.em_distribution : null;
  const flat =
    !Array.isArray(s.em_distribution) && s.em_distribution
      ? (s.em_distribution as Record<string, number>)
      : null;
  return (
    <div className="report-section rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-lg font-semibold">{s.name}</div>
          <div className="text-sm text-slate-500">{s.specialty ?? ""}</div>
        </div>
        {tier === 2 && s.band && <Badge tone={BAND[s.band] ?? "gray"}>{s.band}</Badge>}
      </div>
      {tier === 2 ? (
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Metric label="Accuracy" value={pct(s.accuracy_pct)} />
          <Metric label="Overcoded" value={pct(s.overcode_pct)} />
          <Metric label="Undercoded" value={pct(s.undercode_pct)} />
          <Metric label="Encounters reviewed" value={String(s.encounters_reviewed ?? 0)} />
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-500">{s.accuracy_note}</p>
      )}
      {tier === 2 && s.documentation_gap_pct != null && (
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Metric label="Same fee (coding error, no fee impact)" value={pct(s.same_fee_pct)} />
          <Metric label="Documentation gap" value={pct(s.documentation_gap_pct)} />
          <Metric
            label="Documentation gap at risk (est.)"
            value={usdCents(s.documentation_gap_at_risk_usd ?? 0)}
          />
          {Number(s.not_priced_pct ?? 0) > 0 && (
            <Metric label="Not priced (fee missing)" value={pct(s.not_priced_pct)} />
          )}
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Metric
          label="Dollars missed (per year, est.)"
          value={usd(s.dollars_missed)}
          tone="text-brand-800"
        />
        <Metric
          label="Dollars at risk (est.)"
          value={usd(s.dollars_at_risk)}
          tone="text-amber-700"
        />
      </div>
      <div className="mt-4 text-sm">
        <div className="font-medium">E/M level distribution</div>
        {em?.map((e) => (
          <div key={e.patient_type} className="mt-1 text-slate-600">
            {e.patient_type}:{" "}
            {Object.entries(e.share_pct)
              .map(([c, v]) => `${c} ${pct(v, 0)}`)
              .join(" · ")}
            {e.benchmark_top2_pct !== null && (
              <span className="text-slate-400">
                {" "}
                (top 2 {pct(e.share_top2_pct, 0)} vs {pct(e.benchmark_top2_pct, 0)})
              </span>
            )}
          </div>
        ))}
        {flat && (
          <div className="mt-1 text-slate-600">
            {Object.entries(flat)
              .map(([c, v]) => `${c} ${pct(v, 0)}`)
              .join(" · ")}
          </div>
        )}
        {!em && !flat && <div className="text-slate-500">No E/M visits.</div>}
        <div className="mt-2 text-slate-600">Modifier 25 rate: {pct(s.mod25_rate_pct)}</div>
      </div>
      <div className="mt-4 text-sm">
        <div className="font-medium">Top issues</div>
        <ul className="mt-1 space-y-1">
          {s.top_issues.map((t, i) => (
            <li key={i} className="flex items-center justify-between gap-2">
              <span>{reportWording(providerIssueTitle(t.title))}</span>
              <SeverityBadge severity={t.severity} />
            </li>
          ))}
          {s.top_issues.length === 0 && (
            <li className="text-slate-500">No provider-level issues.</li>
          )}
        </ul>
      </div>
      {s.education_focus && (
        <div className="mt-4 rounded-md bg-brand-50 px-3 py-2 text-sm text-brand-900">
          Education focus: {s.education_focus}
        </div>
      )}
    </div>
  );
}
const Metric = ({ label, value, tone = "" }: { label: string; value: string; tone?: string }) => (
  <div className="rounded-md bg-slate-50 p-3">
    <div className="text-xs text-slate-500">{label}</div>
    <div className={`text-lg font-semibold ${tone}`}>{value}</div>
  </div>
);

export function Scorecards({ p }: { p: ReportPayload }) {
  return (
    <Section
      title="Provider scorecards"
      subtitle={
        p.meta.tier === 1
          ? "Pattern data only. Accuracy needs the documentation audit (Tier 2)."
          : "Coder-verified documentation review"
      }
    >
      {p.meta.tier === 2 && p.tier2 && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3 text-sm">
          <div className="rounded-md border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Undercoding in the sample</div>
            <div className="text-lg font-semibold text-brand-800">
              {usdCents(p.tier2.undercoding.sample_usd)}
            </div>
            <div className="text-xs text-slate-500">
              Projected per year {usd(p.tier2.undercoding.annual_estimate_usd)}.{" "}
              {p.tier2.undercoding.label}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Overcoding exposure in the sample</div>
            <div className="text-lg font-semibold text-amber-700">
              {usdCents(p.tier2.overcoding.sample_usd)}
            </div>
            <div className="text-xs text-slate-500">
              Projected range {usd(p.tier2.overcoding.projected_low_usd)} to{" "}
              {usd(p.tier2.overcoding.projected_high_usd)}. {p.tier2.overcoding.label}
            </div>
          </div>
          {p.tier2.documentation_gap && (
            <div className="rounded-md border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Documentation gap at risk (sample)</div>
              <div className="text-lg font-semibold text-slate-700">
                {usdCents(p.tier2.documentation_gap.at_risk_sample_usd)}
              </div>
              <div className="text-xs text-slate-500">{p.tier2.documentation_gap.label}</div>
            </div>
          )}
          <div className="rounded-md border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Overall accuracy</div>
            <div className="text-lg font-semibold">{pct(p.tier2.accuracy_pct)}</div>
            <div className="text-xs text-slate-500">
              {p.tier2.encounters_sampled} encounters · {p.tier2.lines_reviewed} lines reviewed
              {(() => {
                const c = codingCheckCounts(p);
                return c ? ` · ${c.correct} of ${c.total} checks correct` : "";
              })()}
            </div>
          </div>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {p.scorecards.map((s) => (
          <Card key={s.provider_id} s={s} tier={p.meta.tier} />
        ))}
      </div>
    </Section>
  );
}
