import type { ReportPayload } from "@/types";
import { Alert, Button, Table } from "@/components/ui";
import { num, usd, usdCents } from "@/lib/format";
import { Section } from "./common";

export function Underpayments({ p, onDownloadAppeals }: { p: ReportPayload; onDownloadAppeals?: () => void }) {
  const u = p.underpayments;
  return (
    <div>
      <Section title="Underpayments vs contract" subtitle="Expected = contract (or Medicare PFS) × units, with multiple procedure reduction">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-brand-100 bg-brand-50 p-4">
          <div>
            <div className="text-sm text-brand-800">{num(u.lines ?? 0)} underpaid lines · {usdCents(u.period_usd)} in the period</div>
            <div className="text-2xl font-semibold text-brand-800">{usd(u.annualized_usd)} per year</div>
          </div>
          {onDownloadAppeals && <Button variant="secondary" className="no-print" onClick={onDownloadAppeals}>Download appeal list (CSV)</Button>}
        </div>
        <Table rows={u.by_payer} rowKey={(r) => r.payer} empty="No underpaid lines found." columns={[
          { key: "payer", header: "Payer" }, { key: "lines", header: "Lines", className: "text-right" },
          { key: "usd", header: "Variance in period", className: "text-right", render: (r) => usdCents(r.usd) }]} />
      </Section>
      {u.by_cpt.length > 0 && (
        <Section title="By payer and CPT">
          <Table rows={u.by_cpt} rowKey={(r) => r.payer + r.cpt} columns={[
            { key: "payer", header: "Payer" }, { key: "cpt", header: "CPT" }, { key: "lines", header: "Lines", className: "text-right" },
            { key: "usd", header: "Variance", className: "text-right", render: (r) => usdCents(r.usd) }]} />
        </Section>
      )}
      {u.payers_without_contract?.length > 0 && (
        <Alert kind="info" title="Commercial payers not checked">
          Upload fee schedules for {u.payers_without_contract.join(", ")} to check their payments against your contracts.
        </Alert>
      )}
    </div>
  );
}
