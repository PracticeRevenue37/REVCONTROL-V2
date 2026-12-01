import type { SupplementalAudit as Snapshot } from "@/lib/supplemental-audit";
import { pct, usdCents } from "@/lib/format";

export function SupplementalAudit({ value }: { value: Snapshot }) {
  const r = value.rejections, a = value.patient_ar;
  return <div className="space-y-6">
    <section>
      <h2 className="mb-3 text-lg font-semibold text-foreground">Rejections</h2>
      {r.status === "no_data" ? <p className="text-muted-foreground">No rejection or acknowledgement data supplied.</p> : <>
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[["Rejected claims", r.rejected_claims], ["Open", r.open], ["Fixed", r.rejected_claims - r.open], ["Rejection rate", pct(r.rejection_rate_pct)], ["Average days to fix", r.average_days_to_fix ?? "Not recorded"], ["Open over 48 hours", r.open_over_48h], ["Fixed after 48 hours", r.fixed_over_48h]].map(([k,v]) => <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="font-semibold text-foreground">{v}</dd></div>)}
        </dl>
        <p className="my-3 text-sm text-muted-foreground">{r.rejected_claims} rejected / {r.submitted_claims} submitted claims. {r.denominator} {r.rejected_transactions} rejected transactions (999), excluded from claim rate. {r.timing_unknown} unresolved timing records. Date-only exports use calendar-day precision.</p>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="pr-3" scope="col">Code</th><th className="pr-3" scope="col">Reason</th><th scope="col">Claims</th></tr></thead><tbody>{r.top_reasons.map(t => <tr key={t.code} className="border-t border-border"><td className="py-2 pr-3">{t.code}</td><td className="pr-3">{t.reason}</td><td>{t.claims}</td></tr>)}</tbody></table></div>
      </>}
    </section>
    <section>
      <h2 className="mb-3 text-lg font-semibold text-foreground">Adjustments in payment data</h2>
      <p>{value.adjustments.status === "ok" ? `${value.adjustments.records.toLocaleString("en-US")} remittance records with adjustments; not a write-off assessment.` : "No adjustment data supplied."}</p>
    </section>
    <section>
      <h2 className="mb-3 text-lg font-semibold text-foreground">Patient A/R</h2>
      {a.status === "no_data" ? <p className="text-muted-foreground">No patient-balance aging data supplied.</p> : <>
        <p className="mb-3 text-sm text-muted-foreground">As of {a.as_of}: {usdCents(a.total)} · Over 90 days {pct(a.over_90_pct)} · Over 120 days {pct(a.over_120_pct)}</p>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th scope="col">Aging bucket</th><th scope="col">Patient balance</th></tr></thead><tbody>{a.buckets.map(b => <tr key={b.bucket} className="border-t border-border"><td className="py-2">{b.bucket}</td><td>{usdCents(b.balance)}</td></tr>)}</tbody></table></div>
        <h3 className="my-3 font-medium text-foreground">Top patient balances</h3>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="pr-3" scope="col">Rank (identities withheld)</th><th className="pr-3" scope="col">Balance</th><th className="pr-3" scope="col">Over 90 days</th><th scope="col">Over 120 days</th></tr></thead><tbody>{a.top_balances.map(b => <tr key={b.rank} className="border-t border-border"><td className="py-2 pr-3">{b.rank}</td><td className="whitespace-nowrap pr-3">{usdCents(b.balance)}</td><td className="whitespace-nowrap pr-3">{usdCents(b.over_90)}</td><td className="whitespace-nowrap">{usdCents(b.over_120)}</td></tr>)}</tbody></table></div>
      </>}
    </section>
  </div>;
}