import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { downloadCsv } from "@/lib/csv";
import { supabase } from "@/lib/supabase";
import { date, pct, usd, usdCents } from "@/lib/format";
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Loadable,
  Modal,
  Select,
  Stat,
  Textarea,
} from "@/components/ui";
import {
  NEXT_STATUS,
  activeLedgerRows,
  STATUS_LABEL,
  recoveryStatusText,
  type LedgerRow,
  type RecoveryStatus,
  type RecoverySummary,
} from "@/lib/recovery/types";

const TONE: Record<RecoveryStatus, "gray" | "blue" | "amber" | "green" | "red"> = {
  identified: "gray",
  in_progress: "amber",
  won_awaiting_payment: "blue",
  recovered: "green",
  written_off: "red",
  not_pursued: "gray",
  superseded: "gray",
};
const label = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const today = () => new Date().toISOString().slice(0, 10);

export function RecoveryCharts({ s }: { s: RecoverySummary }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card
        title="By month"
        subtitle="Identified (when found), recovered (when paid) and still open"
      >
        {s.by_month.length ? (
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={s.by_month} margin={{ left: -10, right: 0 }}>
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="3 3"
                  stroke="var(--workspace-line, #ddd)"
                />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => usd(v)}
                  axisLine={false}
                  tickLine={false}
                  width={70}
                />
                <Tooltip formatter={(v) => usdCents(v)} />
                <Legend />
                <Bar
                  dataKey="identified"
                  name="Identified"
                  fill="var(--workspace-ink, #111)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={18}
                />
                <Bar
                  dataKey="recovered"
                  name="Recovered"
                  fill="hsl(var(--success, 158 64% 32%))"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={18}
                />
                <Bar
                  dataKey="open"
                  name="Open"
                  fill="var(--workspace-accent, #f26b1d)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">No ledger lines yet.</p>
        )}
      </Card>
      <Card title="By category">
        {s.by_category.length ? (
          <div className="ui-table-scroll overflow-x-auto">
            <table className="ui-table min-w-full">
              <thead>
                <tr>
                  <th className="th">Category</th>
                  <th className="th text-right">Lines</th>
                  <th className="th text-right">Identified</th>
                  <th className="th text-right">Recovered</th>
                  <th className="th text-right">Open</th>
                </tr>
              </thead>
              <tbody>
                {s.by_category.map((c) => (
                  <tr key={c.engine + c.category}>
                    <td className="td">
                      {label(c.engine)} · {label(c.category)}
                    </td>
                    <td className="td text-right">{c.lines}</td>
                    <td className="td text-right">{usdCents(c.identified)}</td>
                    <td className="td text-right">{usdCents(c.recovered)}</td>
                    <td className="td text-right">{usdCents(c.open)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">No ledger lines yet.</p>
        )}
      </Card>
    </div>
  );
}

export function RecoveryStats({ s }: { s: RecoverySummary }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Stat label="Identified" value={usdCents(s.identified)} hint={`${s.lines} ledger lines`} />
      <Stat
        label="Recovered"
        value={usdCents(s.recovered)}
        tone="money"
        hint={`${s.recovered_lines} lines · ${s.recovered_pct == null ? "-" : pct(s.recovered_pct)} of identified`}
      />
      <Stat
        label="Still open"
        value={usdCents(s.open)}
        hint={
          s.in_progress_paid
            ? `${usdCents(s.in_progress_paid)} partly paid so far`
            : "Identified or in progress"
        }
      />
      <Stat
        label="Average days to recover"
        value={s.avg_days == null ? "-" : String(s.avg_days)}
        hint="From finding to payment"
      />
    </div>
  );
}

/** Practice recovery ledger: totals, charts, ledger lines with status/owner/notes, CSV and ROI PDF exports. */
type Recon = {
  denials_report: number;
  denials_ledger: number;
  underpay_report: number;
  underpay_period: number;
  underpay_ledger: number;
  ar_report: number;
  ar_ledger: number;
  bundling_report: number;
  bundling_ledger: number;
  prevention: number;
  ledger_other_runs: number;
};

/** One line tying the ledger to the latest published report. */
export function Reconciliation({ orgId }: { orgId: string }) {
  const r = useAsync(() => rpc<Recon | null>("recovery_reconciliation", { p_org: orgId }), [orgId]);
  if (!r.data) return null;
  const x = r.data;
  return (
    <p className="text-sm text-muted-foreground" data-testid="recovery-reconciliation">
      Latest-run ledger vs report estimates: recoverable denials {usdCents(x.denials_ledger)} in
      this run's ledger; report estimate {usdCents(x.denials_report)} · underpayments{" "}
      {usdCents(x.underpay_ledger)} in this run's ledger; report period estimate{" "}
      {usdCents(x.underpay_period)}, annual estimate {usdCents(x.underpay_report)} · aged A/R{" "}
      {usdCents(x.ar_ledger)} in this run's ledger; report estimate {usdCents(x.ar_report)} ·
      correctable bundling {usdCents(x.bundling_ledger)} in this run's ledger; report estimate{" "}
      {usdCents(x.bundling_report)}. These scopes may differ; matching lines can remain linked to an
      earlier audit. Preventable future denials ({usdCents(x.prevention)}) are prevention estimates,
      tracked in Trends, not here.
      {Number(x.ledger_other_runs) > 0
        ? ` Earlier-audit ledger entries total ${usdCents(x.ledger_other_runs)}; they are not additional opportunity from this report.`
        : ""}
    </p>
  );
}

type RecoveryLimits = {
  min_line_usd: number;
  max_lines_month: number | null;
  fee_pct: number | null;
  worked_this_month: number;
  lines: { id: string; deadline: string | null; below_min: boolean; skip_reason: string | null }[];
};

/** Why a line is not worked, or its deadline state. */
export function lineTag(
  r: Pick<LedgerRow, "status" | "kind">,
  f: RecoveryLimits["lines"][number] | undefined,
  min: number | undefined,
): string | null {
  if (!f) return null;
  if (f.skip_reason) return f.skip_reason;
  if (r.status === "identified" && f.below_min)
    return `Below minimum (${usdCents(min ?? 25)}) — not worked`;
  if (r.status !== "identified") return null;
  if (f.deadline)
    return new Date(f.deadline) < new Date(new Date().toDateString())
      ? "Past deadline"
      : `Appeal by ${date(f.deadline)}`;
  return "Appeal deadline unknown";
}

/** Display-only fee estimate. Never an invoice (lawyer review pending). */
export const feeOf = (recovered: number, pctValue: number) =>
  Math.round(recovered * pctValue) / 100;
function RoiFee({ s, l }: { s: RecoverySummary; l: RecoveryLimits }) {
  if (l.fee_pct == null) return null;
  const fee = feeOf(s.recovered, l.fee_pct);
  return (
    <Card title="Recovered vs fee" subtitle="Estimate for display — not an invoice">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Recovered (payment-proven)" value={usdCents(s.recovered)} tone="money" />
        <Stat label={`Fee at ${l.fee_pct}%`} value={usdCents(fee)} />
        <Stat label="Net to practice" value={usdCents(s.recovered - fee)} tone="money" />
      </div>
    </Card>
  );
}

export function RecoveryLedger({ orgId }: { orgId: string }) {
  const sum = useAsync(() => rpc<RecoverySummary>("recovery_summary", { p_org: orgId }), [orgId]);
  const list = useAsync(() => rpc<LedgerRow[]>("recovery_list", { p_org: orgId }), [orgId]);
  const lim = useAsync(
    () => rpc<RecoveryLimits>("recovery_limits_view", { p_org: orgId }),
    [orgId],
  );
  const flags = useMemo(() => new Map((lim.data?.lines ?? []).map((l) => [l.id, l])), [lim.data]);
  const [filter, setFilter] = useState("open");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [edit, setEdit] = useState<LedgerRow | null>(null);
  const [history, setHistory] = useState<LedgerRow | null>(null);

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    setMsg(null);
    try {
      const t = await fn();
      if (t) setMsg({ kind: "success", text: t });
      await Promise.all([sum.reload(true), list.reload(true), lim.reload(true)]);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const shown = useMemo(
    () =>
      (list.data ?? []).filter(
        (r) =>
          ((filter === "all" && r.status !== "superseded") ||
            (filter === "open"
              ? ["identified", "in_progress", "won_awaiting_payment"].includes(r.status)
              : r.status === filter)) &&
          `${r.title} ${r.payer ?? ""} ${r.claim_ref ?? ""} ${r.category} ${r.owner ?? ""}`
            .toLowerCase()
            .includes(search.toLowerCase()),
      ),
    [list.data, filter, search],
  );

  const exportCsv = () =>
    run("csv", async () => {
      const rows = activeLedgerRows(list.data ?? []);
      downloadCsv(
        "recovery-ledger.csv",
        rows.map((r) => ({ ...r, status: recoveryStatusText(r, usdCents) })),
        [
          "claim_ref",
          "cpt",
          "payer",
          "engine",
          "category",
          "title",
          "status",
          "identified_amount",
          "recovered_amount",
          "identified_at",
          "recovered_at",
          "check_number",
          "payment_date",
          "evidence_source",
          "owner",
          "notes",
        ],
      );
      return `Exported ${rows.length} ledger lines.`;
    });
  const exportPdf = () =>
    run("pdf", async () => {
      if (!sum.data) return;
      const { buildRoiPdf } = await import("@/lib/recovery/roi-pdf");
      const bytes = await buildRoiPdf(sum.data, today());
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "revcontrol-recovery-report.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return "Recovery report downloaded.";
    });

  return (
    <div className="space-y-4">
      <Loadable state={sum}>
        {(s) => (
          <>
            <RecoveryStats s={s} />
            {lim.data && <RoiFee s={s} l={lim.data} />}
            <Reconciliation orgId={orgId} />
            <RecoveryCharts s={s} />
          </>
        )}
      </Loadable>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {lim.data?.max_lines_month != null && (
        <p className="text-sm" role="status">
          {lim.data.worked_this_month} of {lim.data.max_lines_month} lines worked this month ·
          minimum line {usdCents(lim.data.min_line_usd)}
        </p>
      )}
      <Card
        title="Recovery ledger"
        subtitle="Lines appear when an audit report is published. A later payment file (835) that pays a denied or underpaid line marks it recovered automatically; part-payments stay in progress."
        actions={
          <div className="flex flex-wrap gap-2">
            <Input
              aria-label="Search ledger"
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              aria-label="Show"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              options={[
                ["open", "Open"],
                ["recovered", "Recovered"],
                ["written_off", "Written off"],
                ["not_pursued", "Not pursued"],
                ["superseded", "Superseded — history"],
                ["all", "All"],
              ]}
            />
            <Button variant="secondary" loading={busy === "csv"} onClick={exportCsv}>
              Export CSV
            </Button>
            <Button
              variant="secondary"
              loading={busy === "pdf"}
              disabled={!sum.data}
              onClick={exportPdf}
            >
              ROI report (PDF)
            </Button>
          </div>
        }
      >
        <Loadable state={list}>
          {() =>
            shown.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No ledger lines in this view.
              </p>
            ) : (
              <div className="ui-table-scroll overflow-x-auto">
                <table className="ui-table min-w-full">
                  <thead>
                    <tr>
                      <th className="th">Item</th>
                      <th className="th">Category</th>
                      <th className="th text-right">Identified</th>
                      <th className="th text-right">Recovered</th>
                      <th className="th">Evidence</th>
                      <th className="th">Status</th>
                      <th className="th">Owner</th>
                      <th className="th">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.slice(0, 300).map((r) => (
                      <tr key={r.id}>
                        <td className="td">
                          {r.title}
                          {r.claim_ref && (
                            <div className="text-xs">
                              Claim {r.claim_ref}
                              {r.payer ? ` · ${r.payer}` : ""}
                            </div>
                          )}
                          <div className="text-xs">Found {date(r.identified_at)}</div>
                        </td>
                        <td className="td">{label(r.category)}</td>
                        <td className="td text-right">{usdCents(r.identified_amount)}</td>
                        <td className="td text-right">
                          {r.recovered_amount == null ? "-" : usdCents(r.recovered_amount)}
                        </td>
                        <td className="td text-xs">
                          {r.evidence_source === "835" ? (
                            <>
                              Payment file · {r.check_number ?? "no check #"}
                              <br />
                              {date(r.payment_date)}
                            </>
                          ) : r.evidence_source === "manual" ? (
                            <>
                              Entered by team
                              <br />
                              {date(r.payment_date)}
                            </>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="td">
                          <Badge tone={TONE[r.status]}>{recoveryStatusText(r, usdCents)}</Badge>
                          {lineTag(r, flags.get(r.id), lim.data?.min_line_usd) && (
                            <div className="mt-1 text-xs">
                              {lineTag(r, flags.get(r.id), lim.data?.min_line_usd)}
                            </div>
                          )}
                        </td>
                        <td className="td text-xs">{r.owner ?? "-"}</td>
                        <td className="td">
                          {r.status !== "superseded" && (
                            <Button variant="ghost" onClick={() => setEdit(r)}>Update</Button>
                          )}
                          <Button variant="ghost" onClick={() => setHistory(r)}>History</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {shown.length > 300 && (
                  <p className="mt-2 text-xs">
                    Showing the first 300 of {shown.length}. Use search or Export CSV for the full
                    list.
                  </p>
                )}
              </div>
            )
          }
        </Loadable>
      </Card>
      {history && <LedgerHistory row={history} orgId={orgId} onClose={() => setHistory(null)} />}
      {edit && (
        <EditModal
          row={edit}
          busy={busy}
          onClose={() => setEdit(null)}
          onSave={(fn) => run("save", fn).then(() => setEdit(null))}
        />
      )}
    </div>
  );
}

function LedgerHistory({ row, orgId, onClose }: { row: LedgerRow; orgId: string; onClose: () => void }) {
  const events = useAsync(async () => {
    const { data, error } = await supabase.from("recovery_events")
      .select("id,from_status,to_status,amount,source,changed_at")
      .eq("org_id", orgId).eq("ledger_id", row.id).order("changed_at");
    if (error) throw new Error("Recovery history is unavailable. Please try again.");
    return data ?? [];
  }, [orgId, row.id]);
  return (
    <Modal open onClose={onClose} title="Recovery history">
      <div className="space-y-3 text-sm">
        <strong>{row.title}</strong>
        <p>{STATUS_LABEL[row.status]} · {usdCents(row.identified_amount)} assessed · {date(row.identified_at)}</p>
        {row.owner && <p>Owner: {row.owner}</p>}
        {row.notes && <p>{row.notes}</p>}
        <Loadable state={events}>{(rows) => rows.length ? (
          <ol className="space-y-2">{rows.map((event) => (
            <li key={event.id}>
              {date(event.changed_at)} · {label(event.from_status ?? "identified")} → {label(event.to_status)}
              {event.amount != null ? ` · ${usdCents(event.amount)}` : ""} · {label(event.source)}
            </li>
          ))}</ol>
        ) : <p>No recorded work events.</p>}</Loadable>
      </div>
    </Modal>
  );
}

function EditModal({
  row,
  busy,
  onClose,
  onSave,
}: {
  row: LedgerRow;
  busy: string | null;
  onClose: () => void;
  onSave: (fn: () => Promise<string>) => void;
}) {
  const [status, setStatus] = useState<RecoveryStatus | "">("");
  const [amount, setAmount] = useState(
    row.recovered_amount != null
      ? String(row.recovered_amount)
      : String(row.target_amount ?? row.identified_amount),
  );
  const [when, setWhen] = useState(today());
  const [owner, setOwner] = useState(row.owner ?? "");
  const [notes, setNotes] = useState(row.notes ?? "");
  const needsAmount = status === "recovered";
  const save = () =>
    onSave(async () => {
      if (owner !== (row.owner ?? "") || notes !== (row.notes ?? ""))
        await rpc("recovery_update", { p_line: row.id, p_owner: owner, p_notes: notes });
      if (status)
        await rpc("recovery_set_status", {
          p_line: row.id,
          p_status: status,
          p_amount:
            needsAmount || status === "in_progress" ? (amount ? Number(amount) : null) : null,
          p_date: when,
        });
      return status ? `Status changed to ${STATUS_LABEL[status]}.` : "Saved.";
    });
  return (
    <Modal open onClose={onClose} title={row.title}>
      <div className="space-y-4 text-sm">
        <p>
          {STATUS_LABEL[row.status]} · {usdCents(row.identified_amount)} identified
          {row.recovered_amount != null ? ` · ${usdCents(row.recovered_amount)} recovered` : ""}
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="New status">
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value as RecoveryStatus)}
              placeholder="No change"
              options={NEXT_STATUS[row.status].map((s) => [s, STATUS_LABEL[s]] as [string, string])}
            />
          </Field>
          {(needsAmount || status === "in_progress") && (
            <Field label="Amount received ($)">
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
          )}
          {needsAmount && (
            <Field label="Payment date">
              <Input
                type="date"
                max={today()}
                value={when}
                onChange={(e) => setWhen(e.target.value)}
              />
            </Field>
          )}
        </div>
        <Field label="Owner">
          <Input
            maxLength={120}
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            placeholder="Who is working this"
          />
        </Field>
        <Field label="Notes" hint="Do not enter patient names or other patient details.">
          <Textarea
            rows={3}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={busy === "save"}
            disabled={needsAmount && !(Number(amount) > 0)}
            hint="Enter the amount"
            onClick={save}
          >
            Save
          </Button>
        </div>
        <p className="text-xs">Every change is written to the audit log.</p>
      </div>
    </Modal>
  );
}
