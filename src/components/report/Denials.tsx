import type { ReportPayload } from "@/types";
import { Button, Table } from "@/components/ui";
import { num, pct, usd, usdCents } from "@/lib/format";
import { denialReasonLabel, reportWording } from "@/lib/report-wording";
import { Bars, NotEnoughData, Section } from "./common";

export function Denials({
  p,
  onDownloadAppeals,
}: {
  p: ReportPayload;
  onDownloadAppeals?: () => void;
}) {
  const d = p.denials;
  if (d.status === "insufficient_data")
    return <NotEnoughData message="Upload 835 remittance files or a payment detail report." />;
  return (
    <div>
      <Section
        title="Denial rate by payer"
        subtitle="Denied lines ÷ total lines, and denied dollars ÷ billed dollars"
      >
        <Bars
          data={d.by_payer.map((r) => ({ ...r, payer: reportWording(r.payer) }))}
          x="payer"
          bars={[
            { key: "denial_rate_lines_pct", label: "Denial rate (lines) %" },
            { key: "denial_rate_dollars_pct", label: "Denial rate ($) %" },
          ]}
        />
        <Table
          rows={d.by_payer}
          rowKey={(r) => r.payer}
          columns={[
            { key: "payer", header: "Payer", render: (r) => reportWording(r.payer) },
            { key: "lines", header: "Lines", className: "text-right", render: (r) => num(r.lines) },
            {
              key: "denied_lines",
              header: "Denied",
              className: "text-right",
              render: (r) => num(r.denied_lines),
            },
            {
              key: "rate",
              header: "Rate (lines)",
              className: "text-right",
              render: (r) => pct(r.denial_rate_lines_pct, 2),
            },
            {
              key: "denied_usd",
              header: "Denied $",
              className: "text-right",
              render: (r) => usdCents(r.denied_usd),
            },
          ]}
        />
      </Section>
      <Section
        title="Top denial reasons by dollars"
        subtitle={
          d.preventable_share_pct !== null
            ? `${pct(d.preventable_share_pct)} of denials are in preventable categories`
            : undefined
        }
      >
        <Table
          rows={d.top_reasons}
          rowKey={(r) => r.category}
          columns={[
            { key: "category", header: "Reason category", render: (r) => denialReasonLabel(r.category) },
            { key: "lines", header: "Lines", className: "text-right" },
            {
              key: "billed_usd",
              header: "Billed $",
              className: "text-right",
              render: (r) => usdCents(r.billed_usd),
            },
            {
              key: "expected_usd",
              header: "Expected payment $",
              className: "text-right",
              render: (r) => usdCents(r.expected_usd),
            },
          ]}
        />
      </Section>
      {d.trend?.length > 0 && (
        <Section title="Denials by month">
          <Bars data={d.trend} x="month" bars={[{ key: "denied_usd", label: "Denied $" }]} money />
        </Section>
      )}
      <Section
        title="Recoverable denials — Estimate"
        subtitle="Still inside the appeal window × historical overturn rate; recovery is not guaranteed"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-brand-100 bg-brand-50 p-4">
          <div>
            <div className="text-sm text-brand-800">Estimated recoverable</div>
            <div className="text-2xl font-semibold text-brand-800">{usd(d.recoverable_usd)}</div>
          </div>
          {onDownloadAppeals && (
            <Button variant="secondary" className="no-print" onClick={onDownloadAppeals}>
              Download recoverable list (CSV)
            </Button>
          )}
        </div>
        {Number(d.timely_filing_lines) > 0 && (
          <p className="mt-2 text-sm text-red-700">
            {d.timely_filing_lines} timely filing denials cannot be recovered.
          </p>
        )}
      </Section>
    </div>
  );
}
