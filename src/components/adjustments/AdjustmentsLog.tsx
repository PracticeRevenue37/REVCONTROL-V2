import { useMemo, useState } from "react";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { date, usdCents } from "@/lib/format";
import { looksLikePatientDetails, PATIENT_DETAILS_WARNING } from "@/lib/phi-hint";
import {
  adjustmentMonthKey,
  filterAdjustments,
  type AdjustmentLogRow,
} from "@/lib/adjustments-log";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  Loadable,
  Modal,
  Select,
  Stat,
  Textarea,
} from "@/components/ui";

/** 12-month adjustments and write-offs log, behind default-OFF feature flag adjustments_log. */
export function AdjustmentsLog({ orgId }: { orgId: string }) {
  const q = useAsync(
    () => rpc<AdjustmentLogRow[]>("adjustment_log_list", { p_org: orgId }),
    [orgId],
  );
  const [month, setMonth] = useState("");
  const [payer, setPayer] = useState("");
  const [provider, setProvider] = useState("");
  const [carc, setCarc] = useState("");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [editing, setEditing] = useState<AdjustmentLogRow | null>(null);
  const [note, setNote] = useState("");
  const [marked, setMarked] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const allRows = q.data ?? [];
  const months = useMemo(
    () => [...new Set(allRows.map(adjustmentMonthKey).filter(Boolean))].sort().reverse(),
    [allRows],
  );
  const payers = useMemo(
    () => [...new Set(allRows.map((r) => r.payer).filter(Boolean))].sort(),
    [allRows],
  );
  const providers = useMemo(
    () => [...new Set(allRows.map((r) => r.provider).filter(Boolean))].sort(),
    [allRows],
  );
  const carcs = useMemo(
    () =>
      [...new Set(allRows.map((r) => (r.carc ?? "").trim().toUpperCase()).filter(Boolean))].sort(),
    [allRows],
  );

  const shown = useMemo(
    () =>
      filterAdjustments(allRows, {
        ...(month ? { month } : {}),
        ...(payer ? { payer } : {}),
        ...(provider ? { provider } : {}),
        ...(carc ? { carc } : {}),
        flaggedOnly,
      }),
    [allRows, month, payer, provider, carc, flaggedOnly],
  );

  const totalAmt = shown.reduce((s, r) => s + Number(r.adjustment_amount ?? 0), 0);
  const flaggedCount = shown.filter((r) => r.flags.length > 0).length;
  const reversalCount = shown.filter((r) => r.marked_for_reversal).length;

  const openModal = (r: AdjustmentLogRow) => {
    setEditing(r);
    setMarked(r.marked_for_reversal ? true : true);
    setNote(r.reversal_note ?? "");
    setMsg(null);
  };

  const saveReversal = async () => {
    if (!editing) return;
    if (marked && !note.trim()) {
      setMsg({ kind: "error", text: "Enter a short note explaining why to reverse this adjustment." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await rpc("adjustment_mark_reversal", {
        p_remit: editing.remit_id,
        p_marked: marked,
        p_note: note.trim(),
      });
      setEditing(null);
      setMsg({
        kind: "success",
        text: marked ? "Adjustment marked for reversal." : "Reversal mark removed.",
      });
      await q.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Adjustments (shown)" value={usdCents(totalAmt)} hint={`${shown.length} lines`} />
        <Stat label="Flagged for review" value={String(flaggedCount)} />
        <Stat label="Marked for reversal" value={String(reversalCount)} />
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Card
        title="Adjustments log (last 12 months)"
        subtitle="Flags write-offs still inside the filing or appeal window, CO-45 larger than the fee schedule allows, and adjustments without a reason code."
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Month">
            <Select
              aria-label="Filter by month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              options={[["", "All months"], ...months.map((m) => [m, m] as [string, string])]}
            />
          </Field>
          <Field label="Payer">
            <Select
              aria-label="Filter by payer"
              value={payer}
              onChange={(e) => setPayer(e.target.value)}
              options={[["", "All payers"], ...payers.map((p) => [p, p] as [string, string])]}
            />
          </Field>
          <Field label="Provider">
            <Select
              aria-label="Filter by provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              options={[
                ["", "All providers"],
                ...providers.map((p) => [p, p] as [string, string]),
              ]}
            />
          </Field>
          <Field label="CARC">
            <Select
              aria-label="Filter by CARC"
              value={carc}
              onChange={(e) => setCarc(e.target.value)}
              options={[
                ["", "All reason codes"],
                ["__missing__", "No reason code"],
                ...carcs.map((c) => [c, `CARC ${c}`] as [string, string]),
              ]}
            />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox
              label="Flagged only"
              checked={flaggedOnly}
              onChange={(e) => setFlaggedOnly(e.target.checked)}
            />
          </div>
        </div>
        <Loadable state={q}>
          {() =>
            shown.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-muted">
                No adjustments match these filters in the last 12 months.
              </p>
            ) : (
              <div className="ui-table-scroll overflow-x-auto">
                <table className="ui-table min-w-full">
                  <thead>
                    <tr>
                      <th className="th">Date</th>
                      <th className="th">Claim / CPT</th>
                      <th className="th">Payer / Provider</th>
                      <th className="th">CARC</th>
                      <th className="th text-right">Adjustment</th>
                      <th className="th">Flags</th>
                      <th className="th">Reversal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.remit_id}>
                        <td className="td whitespace-nowrap">
                          <div>{r.check_date ? date(r.check_date) : "-"}</div>
                          <div className="text-xs text-ink-muted">
                            DOS {r.dos ? date(r.dos) : "-"}
                          </div>
                        </td>
                        <td className="td">
                          <div>{r.claim_ref ?? "-"}</div>
                          <div className="text-xs text-ink-muted">{r.cpt}</div>
                        </td>
                        <td className="td">
                          <div>{r.payer}</div>
                          <div className="text-xs text-ink-muted">{r.provider}</div>
                        </td>
                        <td className="td">
                          {r.carc ? (
                            `${r.group_code ? `${r.group_code}-` : ""}${r.carc}`
                          ) : (
                            <Badge tone="red">Missing</Badge>
                          )}
                        </td>
                        <td className="td text-right whitespace-nowrap">
                          <div>{usdCents(r.adjustment_amount)}</div>
                          {r.contracted_allowed != null && (
                            <div className="text-xs text-ink-muted">
                              Fee sched {usdCents(r.contracted_allowed)}
                            </div>
                          )}
                        </td>
                        <td className="td">
                          {r.flags.length === 0 ? (
                            <span className="text-xs text-ink-muted">None</span>
                          ) : (
                            <div className="space-y-1">
                              {r.flags.map((f) => (
                                <div key={f.code}>
                                  <Badge tone={f.tone}>{f.label}</Badge>
                                  <div className="text-xs text-ink-muted">{f.detail}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="td">
                          {r.marked_for_reversal && (
                            <div className="mb-1">
                              <Badge tone="amber">Marked for reversal</Badge>
                              {r.reversal_note && (
                                <div className="mt-0.5 text-xs text-ink-muted">
                                  {r.reversal_note}
                                </div>
                              )}
                            </div>
                          )}
                          <Button
                            variant="secondary"
                            className="!py-1"
                            onClick={() => openModal(r)}
                          >
                            {r.marked_for_reversal ? "Edit note" : "Mark for reversal"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loadable>
      </Card>
      {editing && (
        <Modal
          open
          onClose={() => setEditing(null)}
          title={`Adjustment reversal — ${editing.claim_ref ?? editing.cpt}`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button onClick={saveReversal} loading={busy}>
                Save
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Checkbox
              label="Mark this adjustment for reversal"
              checked={marked}
              onChange={(e) => setMarked(e.target.checked)}
            />
            <Field
              label="Note"
              required={marked}
              hint="Do not include patient names, DOB, or full account numbers."
            >
              <Textarea
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Written off before 90-day filing window expired; request reversal and rebill."
              />
            </Field>
            {looksLikePatientDetails(note) && (
              <Alert kind="warning">{PATIENT_DETAILS_WARNING}</Alert>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}