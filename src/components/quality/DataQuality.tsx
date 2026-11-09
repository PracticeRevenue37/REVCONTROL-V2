import { useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { reportCallError, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { downloadCsv } from "@/lib/csv";
import { Alert, Badge, Button, Card, Loadable, Select } from "@/components/ui";
import {
  BLOCKING_LABEL,
  ISSUE_LABEL,
  STANDARD_PAYER_NAMES,
  dqBand,
  dqSummary,
  scoredIssues,
  suggestPayer,
  topIssues,
  type DataQuality,
} from "@/lib/data-quality";

/** Issue list CSV: masked claim reference, date, code, issue. No patient names or account numbers. */
export async function downloadIssueList(orgId: string, label = "data-quality-issues") {
  // The API returns at most 1,000 rows per request, so page through every issue in a stable order.
  const PAGE = 1000;
  const all: { issue: string; claim_ref: string; dos: string; code: string; detail: string }[] = [];
  for (let from = 0; ; from += PAGE) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (
      supabase.rpc("data_quality_issues" as never, { p_org: orgId } as never) as any
    )
      .order("issue")
      .order("claim_ref")
      .order("dos")
      .order("code")
      .order("line_id", { nullsFirst: true })
      .order("detail")
      .range(from, from + PAGE - 1);
    if (error) {
      toast.error("Could not build the issue list. Please try again.");
      return;
    }
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  await rpc("log_event", {
    p_action: "download_data_quality_issues",
    p_entity: "organizations",
    p_entity_id: orgId,
  }).catch(() => null);
  const rows = all.map((r) => ({
    issue: ISSUE_LABEL[r.issue] ?? r.issue,
    claim: r.claim_ref,
    date_of_service: r.dos,
    code: r.code,
    detail: r.detail,
  }));
  downloadCsv(`${label}.csv`, rows, ["issue", "claim", "date_of_service", "code", "detail"]);
}

/** Compact score + summary + top issues. Used on the upload center, run status and report. */
export function DataQualityBox({
  dq,
  orgId,
  title = "Data quality",
}: {
  dq: DataQuality;
  orgId?: string;
  title?: string;
}) {
  const band = dqBand(dq.score);
  const top = topIssues(dq);
  return (
    <section className="data-quality-box rounded-md border border-slate-200 p-4" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck size={20} aria-hidden="true" />
          <div>
            <h3 className="text-base font-semibold">
              {title}: {dq.score}/100 <Badge tone={band.tone}>{band.label}</Badge>
            </h3>
            <p className="text-sm">{dqSummary(dq)}.</p>
          </div>
        </div>
        {orgId && scoredIssues(dq).length > 0 && (
          <Button variant="secondary" className="no-print" onClick={() => downloadIssueList(orgId)}>
            <Download size={15} aria-hidden="true" /> Download issue list
          </Button>
        )}
      </div>
      {top.length > 0 ? (
        <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-3">
          {top.map((i) => (
            <li key={i.code}>
              {ISSUE_LABEL[i.code] ?? i.code}: <strong>{i.count.toLocaleString("en-US")}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm">No issues found.</p>
      )}
    </section>
  );
}

/** Upload center panel: live score for the practice's current data, blocking reasons and payer confirmation. */
export function DataQualityPanel() {
  const { ctx } = useAuth();
  const org = ctx?.org_id;
  const dq = useAsync(async () => {
    if (!org) return null;
    const { data, error } = await supabase.rpc(
      "data_quality_report" as never,
      { p_org: org } as never,
    );
    if (error) {
      reportCallError("rpc", "data_quality_report", error.code || "RPC_ERROR");
      throw new Error("Data quality checks are unavailable right now.");
    }
    return data as unknown as DataQuality;
  }, [org]);
  return (
    <Card
      title="Data quality"
      subtitle="Checked after every upload. Only missing required data blocks the audit; everything else is a warning."
    >
      <Loadable state={dq}>
        {(d) =>
          d && (
            <div className="space-y-3">
              {d.blocking ? (
                <Alert kind="error" title="The audit can't start yet">
                  {d.blocking_reasons.map((r) => (
                    <div key={r}>{BLOCKING_LABEL[r] ?? r}</div>
                  ))}
                </Alert>
              ) : (
                scoredIssues(d).length > 0 && (
                  <Alert kind="warning">
                    These warnings don't stop the audit, but fixing them makes the dollar figures
                    more reliable.
                  </Alert>
                )
              )}
              {d.total_lines > 0 && <DataQualityBox dq={d} orgId={org} />}
              <PayerMapping onSaved={() => dq.reload(true)} />
            </div>
          )
        }
      </Loadable>
    </Card>
  );
}

type PayerRow = {
  id: string;
  name: string;
  standard_name: string | null;
  standard_confirmed: boolean;
};

function PayerMapping({ onSaved }: { onSaved: () => void }) {
  const { ctx } = useAuth();
  const owner = ctx?.role === "practice_owner";
  const payers = useAsync(async () => {
    const { data, error } = await supabase
      .from("payers")
      .select("id,name,standard_name,standard_confirmed")
      .eq("org_id", ctx!.org_id)
      .order("name");
    if (error) throw error;
    return data as unknown as PayerRow[];
  }, [ctx?.org_id]);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const save = async (p: PayerRow, name: string) => {
    setBusy(p.id);
    const { error } = await supabase.rpc(
      "confirm_payer_mapping" as never,
      { p_payer: p.id, p_standard: name } as never,
    );
    setBusy(null);
    if (error) return toast.error("Could not save this payer. Please try again.");
    toast.success(`${p.name} confirmed as ${name}.`);
    payers.reload(true);
    onSaved();
  };
  return (
    <Loadable state={payers}>
      {(rows) => {
        const pending = rows.filter((r) => !r.standard_confirmed);
        if (!rows.length) return null;
        return (
          <div>
            <h3 className="text-sm font-semibold">
              {pending.length
                ? `Payer names to confirm (${pending.length})`
                : "Payer names: all confirmed"}
            </h3>
            {pending.length > 0 && (
              <p className="mt-1 text-sm">
                These don't affect your data quality score. Matching each name to a standard payer
                makes payer comparisons in the report more accurate.
              </p>
            )}
            {pending.length > 0 && (
              <ul className="mt-2 divide-y divide-slate-100">
                {pending.map((p) => {
                  const value = choice[p.id] ?? suggestPayer(p.name) ?? "";
                  return (
                    <li key={p.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                      <span className="min-w-[10rem] flex-1">{p.name}</span>
                      <div className="w-60">
                        <Select
                          aria-label={`Standard name for ${p.name}`}
                          value={value}
                          disabled={!owner}
                          onChange={(e) => setChoice({ ...choice, [p.id]: e.target.value })}
                          options={STANDARD_PAYER_NAMES}
                          placeholder="Choose a standard name"
                        />
                      </div>
                      {owner && (
                        <Button
                          variant="secondary"
                          className="!py-1"
                          loading={busy === p.id}
                          disabled={!value}
                          hint="Choose a value first"
                          onClick={() => save(p, value)}
                        >
                          Confirm
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {!owner && pending.length > 0 && (
              <p className="mt-1 text-sm">The practice owner can confirm these names.</p>
            )}
          </div>
        );
      }}
    </Loadable>
  );
}
