import type { ReportPayload } from "@/types";
import { Table } from "@/components/ui";
import { usdCents } from "@/lib/format";
import { reportWording } from "@/lib/report-wording";
import { Section } from "./common";

export function NoPayerResponse({ value }: { value: NonNullable<ReportPayload["no_payer_response"]> }) {
  return <Section title="No payer response" subtitle={`As of ${value.as_of}`}>
    <p className="mb-3">{value.claims} overdue claims / {usdCents(value.billed)} billed. {value.rejected_open} rejected-open claims are separate and excluded from this total.</p>
    <Table rows={value.by_payer} rowKey={r => r.payer} columns={[
      { key: "payer", header: "Payer", render: r => reportWording(r.payer) },
      { key: "claims", header: "Claims" },
      { key: "billed", header: "Billed", render: r => usdCents(r.billed) },
      { key: "follow_up_days", header: "Follow-up days" },
    ]} />
  </Section>;
}