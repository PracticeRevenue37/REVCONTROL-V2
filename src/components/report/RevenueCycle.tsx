import type { ReportPayload } from "@/types";
import { Table } from "@/components/ui";
import { date, usdCents } from "@/lib/format";
import { KpiTiles } from "./KpiTiles";
import { Bars, Lines, NotEnoughData, Section } from "./common";
import { arSnapshot } from "@/lib/report-display";
import { reportWording } from "@/lib/report-wording";

export function RevenueCycle({ p }: { p: ReportPayload }) {
  const rc = p.revenue_cycle;
  const { buckets } = arSnapshot(p);
  const byPayer = [...new Set((rc.ar_by_payer ?? []).map(row => row.payer))].map(payer =>
    Object.fromEntries([
      ["payer", payer],
      ...buckets.map(({ bucket }) => [bucket, (rc.ar_by_payer ?? [])
        .filter(row => row.payer === payer && row.bucket === bucket)
        .reduce((sum, row) => sum + Number(row.balance), 0)]),
    ]),
  );
  return (
    <div>
      <Section title="Revenue cycle health">
        <KpiTiles kpis={p.kpis} />
      </Section>
      {rc.status === "insufficient_data" ? (
        <NotEnoughData message="Upload an A/R aging report by payer." />
      ) : (
        <Section
          title="A/R aging"
          subtitle={`As of ${date(rc.ar_as_of)} · total ${usdCents(rc.total_ar)}`}
        >
          <Bars
            data={buckets}
            x="bucket"
            bars={[{ key: "balance", label: "Balance" }]}
            money
          />
          <Table
            rows={byPayer}
            rowKey={(r) => String(r.payer)}
            columns={[
              { key: "payer", header: "Payer", className: "min-w-48", render: (r) => reportWording(String(r.payer)) },
              ...["0-30", "31-60", "61-90", "91-120", "120+"].map((b) => ({
                key: b,
                header: `${b} days`,
                className: "min-w-24 whitespace-nowrap text-right",
                render: (r: Record<string, unknown>) => usdCents(r[b]),
              })),
            ]}
          />
        </Section>
      )}
      {rc.collections_trend?.length > 0 && (
        <Section
          title="Collections trend by month"
          subtitle="Charges by date of service, payer payments by check date"
        >
          <Lines
            data={rc.collections_trend}
            x="month"
            lines={[
              { key: "charges", label: "Charges" },
              { key: "payments", label: "Payments" },
            ]}
          />
        </Section>
      )}
    </div>
  );
}
