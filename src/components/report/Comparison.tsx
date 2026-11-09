import type { ReportPayload } from "@/types";
import { Table } from "@/components/ui";
import { date, pct, usd } from "@/lib/format";
import { Section } from "./common";

const arrow = (a: number | null, b: number | null, goodUp: boolean) => {
  if (a === null || b === null) return "";
  const better = goodUp ? b > a : b < a;
  return b === a ? " =" : better ? " ▲ better" : " ▼ worse";
};

/** 90-day re-audit comparison (PRD 19.2). */
export function Comparison({ p }: { p: ReportPayload }) {
  const c = p.comparison!;
  return (
    <div>
      <Section
        title="Re-audit comparison"
        subtitle={`Baseline ${date(c.baseline_period?.[0])}–${date(c.baseline_period?.[1])} vs re-audit ${date(c.reaudit_period?.[0])}–${date(c.reaudit_period?.[1])}`}
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-2 text-sm">
          <div className="rounded-md border border-slate-200 p-3">
            Denial rate: {pct(c.denial_rate_pct.baseline)} →{" "}
            <strong>{pct(c.denial_rate_pct.reaudit)}</strong>
            {arrow(c.denial_rate_pct.baseline, c.denial_rate_pct.reaudit, false)}
          </div>
          <div className="rounded-md border border-slate-200 p-3">
            Denied dollars per year: {usd(c.denied_usd_annual.baseline)} →{" "}
            <strong>{usd(c.denied_usd_annual.reaudit)}</strong>
          </div>
        </div>
        <Table
          rows={c.providers}
          rowKey={(r) => r.provider}
          columns={[
            { key: "provider", header: "Provider" },
            {
              key: "acc",
              header: "Accuracy",
              render: (r) => (
                <>
                  {pct(r.accuracy_pct.baseline)} → <strong>{pct(r.accuracy_pct.reaudit)}</strong>
                  {arrow(r.accuracy_pct.baseline, r.accuracy_pct.reaudit, true)}
                </>
              ),
            },
            {
              key: "over",
              header: "Overcode",
              render: (r) => `${pct(r.overcode_pct.baseline)} → ${pct(r.overcode_pct.reaudit)}`,
            },
            {
              key: "under",
              header: "Undercode",
              render: (r) => `${pct(r.undercode_pct.baseline)} → ${pct(r.undercode_pct.reaudit)}`,
            },
            {
              key: "em",
              header: "99214/99215 share",
              render: (r) => `${pct(r.em_top2_pct.baseline)} → ${pct(r.em_top2_pct.reaudit)}`,
            },
            { key: "rec", header: "Recovered (est.)", render: (r) => usd(r.dollars_recovered_est) },
            {
              key: "recurring",
              header: "Repeated after education",
              render: (r) =>
                r.recurring_issues ? (
                  <span className="font-semibold text-red-700">{r.recurring_issues} (high)</span>
                ) : (
                  "0"
                ),
            },
          ]}
        />
      </Section>
    </div>
  );
}
