import type { ReportPayload } from "@/types";
import { Alert, Button, Table } from "@/components/ui";
import { num, usd, usdCents } from "@/lib/format";
import { Section } from "./common";
import { UNDERPAYMENT_NOTE } from "@/lib/underpayment-presentation";
import { reportWording } from "@/lib/report-wording";

export function Underpayments({
  p,
  onDownloadAppeals,
}: {
  p: ReportPayload;
  onDownloadAppeals?: () => void;
}) {
  const u = p.underpayments;
  return (
    <div>
      <Section
        title="Underpayments vs contract"
        subtitle="Expected allowed = contract (or Medicare PFS) × units, with applicable contract and multiple-procedure adjustments"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-brand-100 bg-brand-50 p-4">
          <div>
            <div className="text-sm text-brand-800">
              {num(u.lines ?? 0)} underpaid lines · {usdCents(u.period_usd)} in the period
            </div>
            <div className="text-2xl font-semibold text-brand-800">
              {usd(u.annualized_usd)} per year
            </div>
          </div>
          {onDownloadAppeals && (
            <Button variant="secondary" className="no-print" onClick={onDownloadAppeals}>
              Download appeal list (CSV)
            </Button>
          )}
        </div>
        <Table
          rows={u.by_payer}
          rowKey={(r) => r.payer}
          empty="No underpaid lines found."
          columns={[
            { key: "payer", header: "Payer", render: (r) => reportWording(r.payer) },
            { key: "lines", header: "Lines", className: "text-right" },
            {
              key: "usd",
              header: "Allowed variance in period",
              className: "text-right",
              render: (r) => usdCents(r.usd),
            },
          ]}
        />
        <p className="mt-3 text-sm text-muted-foreground">{UNDERPAYMENT_NOTE}</p>
      </Section>
      {u.by_cpt.length > 0 && (
        <Section title="By payer and CPT">
          <Table
            rows={u.by_cpt}
            rowKey={(r) => r.payer + r.cpt}
            columns={[
              { key: "payer", header: "Payer", render: (r) => reportWording(r.payer) },
              { key: "cpt", header: "CPT" },
              { key: "lines", header: "Lines", className: "text-right" },
              {
                key: "usd",
                header: "Allowed variance",
                className: "text-right",
                render: (r) => usdCents(r.usd),
              },
            ]}
          />
        </Section>
      )}
      {u.payers_without_contract?.length > 0 && (
        <Alert kind="info" title="Commercial payers not checked">
          Upload fee schedules for {u.payers_without_contract.map(reportWording).join(", ")} to check their payments
          against your contracts.
        </Alert>
      )}
      {!!u.calculation_lines?.length && (
        <Section title="Expected allowance calculations">
          <div className="space-y-3">
            {u.calculation_lines.map((l, i) => (
              <div key={i} className="border-b border-border pb-3">
                <strong>
                  {l.cpt} ·{" "}
                  {l.expected === null
                    ? "Not evaluated"
                    : `Expected allowed ${usdCents(l.expected)}`}
                </strong>
                <p className="text-sm">
                  {l.steps
                    .map(
                      (s) =>
                        `${s.step}${s.amount !== undefined ? ` ${usdCents(s.amount)}` : ""}${s.factor !== undefined ? ` × ${s.factor}` : ""}${s.rank !== undefined ? ` (rank ${s.rank})` : ""}`,
                    )
                    .join(" → ")}
                </p>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
