import { useState } from "react";
import { errorText, rpc } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { date, usdCents } from "@/lib/format";
import { looksLikePatientDetails, PATIENT_DETAILS_WARNING } from "@/lib/phi-hint";
import type { AdjustmentCasRow, AdjustmentPage } from "@/lib/adjustments-log";
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Loadable, Modal, Select, Stat, Textarea } from "@/components/ui";
export function AdjustmentsLog({ orgId }: { orgId: string }) {
  const [month, setMonth] = useState("");
  const [payer, setPayer] = useState("");
  const [provider, setProvider] = useState("");
  const [carc, setCarc] = useState("");
  const [flagged, setFlagged] = useState(false);
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<AdjustmentCasRow | null>(null);
  const [note, setNote] = useState("");
  const [marked, setMarked] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const options = useAsync(async () => {
    const [p, d] = await Promise.all([supabase.from("payers").select("id,name").eq("org_id", orgId).order("name"), supabase.from("providers").select("id,full_name").eq("org_id", orgId).order("full_name")]);
    if (p.error) throw p.error; if (d.error) throw d.error;
    return { payers: p.data ?? [], providers: d.data ?? [] };
  }, [orgId]);
  const q = useAsync(() => rpc<AdjustmentPage>("adjustment_log_page_0186", { p_org: orgId, p_offset: offset, p_limit: 50, p_month: month ? `${month}-01` : null, p_payer: payer || null, p_provider: provider || null, p_carc: carc || null, p_flagged_only: flagged }), [orgId, offset, month, payer, provider, carc, flagged]);
  const change = (fn: () => void) => { setOffset(0); fn(); };
  const save = async () => {
    if (!editing) return;
    if (marked && !note.trim()) return setMsg({ kind: "error", text: "Enter the corrective action." });
    setBusy(true); setMsg(null);
    try {
      await rpc("adjustment_mark_reversal_0186", { p_remit: editing.remit_id, p_index: editing.adjustment_index, p_fingerprint: editing.source_fingerprint, p_marked: marked, p_corrective_action: note.trim() });
      setEditing(null); await q.reload(true); setMsg({ kind: "success", text: "Adjustment review saved. No financial posting was changed." });
    } catch (e) { setMsg({ kind: "error", text: errorText(e) }); } finally { setBusy(false); }
  };
  const row = (r: AdjustmentCasRow) => <tr key={`${r.remit_id}:${r.adjustment_index}:${r.source_fingerprint}`}>
    <td className="td"><div>{r.posting_date ? date(r.posting_date) : "Unknown"}</div><div className="text-xs">Posted by: {r.posted_by || "Unknown"}</div></td>
    <td className="td"><div>{r.claim_ref ?? "Unknown"} · {r.cpt}</div><div className="text-xs">Patient {r.patient_ref ?? "Unknown"}</div></td>
    <td className="td">{r.payer}<div className="text-xs">{r.provider}</div></td>
    <td className="td">{r.carc ? `${r.group_code ?? ""}-${r.carc}` : "Unknown"}<div className="text-xs">{r.reason || "Unknown"}</div></td>
    <td className="td whitespace-nowrap text-right">{usdCents(r.adjustment_amount)}</td>
    <td className="td"><div className="space-y-1">{r.inside_window && <Badge tone="amber">Inside verified filing/appeal window</Badge>}{r.co45_over_schedule && <Badge tone="red">CO-45 exceeds fee schedule</Badge>}{r.missing_reason_code && <Badge tone="red">No reason code</Badge>}<div className="text-xs">Filing: {r.filing_deadline ? date(r.filing_deadline) : "Unknown"}; appeal: {r.appeal_deadline ? date(r.appeal_deadline) : "Unknown"}</div></div></td>
    <td className="td">{r.marked_for_reversal && <Badge tone="amber">Marked for reversal</Badge>}<div className="text-xs">{r.corrective_action}</div><Button variant="secondary" onClick={() => { setEditing(r); setNote(r.corrective_action ?? ""); setMarked(true); setMsg(null); }}>{r.marked_for_reversal ? "Edit corrective action" : "Mark for reversal"}</Button></td>
  </tr>;
  return <div className="space-y-4">
    {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    <Loadable state={q}>{page => <div className="grid gap-3 sm:grid-cols-3"><Stat label="Adjustments — filtered total" value={usdCents(page.amount)} hint={`${page.total} CAS rows`} /><Stat label="Rows" value={String(page.total)} /><Stat label="Unknown posting date" value={String(page.unknown_date_rows)} /></div>}</Loadable>
    <Card title="Adjustments log — last 12 months">
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Month"><Input type="month" value={month} onChange={e => change(() => setMonth(e.target.value))} /></Field>
        <Field label="Payer"><Select value={payer} onChange={e => change(() => setPayer(e.target.value))} options={[["", "All payers"], ...(options.data?.payers ?? []).map(p => [p.id, p.name] as [string,string])]} /></Field>
        <Field label="Provider"><Select value={provider} onChange={e => change(() => setProvider(e.target.value))} options={[["", "All providers"], ...(options.data?.providers ?? []).map(p => [p.id, p.full_name] as [string,string])]} /></Field>
        <Field label="CARC"><Input maxLength={40} placeholder="All codes; __missing__ for unknown" value={carc} onChange={e => change(() => setCarc(e.target.value))} /></Field>
        <Checkbox label="Flagged only" checked={flagged} onChange={e => change(() => setFlagged(e.target.checked))} />
      </div>
      <Loadable state={q}>{page => <>
        {page.rows.length === 0 ? <p>No adjustments match these filters.</p> : <div className="ui-table-scroll overflow-x-auto"><table className="ui-table min-w-full"><thead><tr>{["Posting date / poster", "Claim / patient / CPT", "Payer / provider", "Code / reason", "Adjustment", "Verified evidence", "Corrective action"].map(h => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>{page.rows.filter(r => r.period_date !== null).map(row)}{page.rows.some(r => r.period_date === null) && <tr><th colSpan={7} className="th">Unknown posting date — not proven within the last 12 months</th></tr>}{page.rows.filter(r => r.period_date === null).map(row)}</tbody></table></div>}
        <div className="mt-4 flex flex-wrap items-center gap-3"><Button variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</Button><span>{page.total ? `${offset + 1}–${offset + page.rows.length} of ${page.total}` : "0 rows"}</span><Button variant="secondary" disabled={offset + 50 >= page.total} onClick={() => setOffset(offset + 50)}>Next</Button></div>
      </>}</Loadable>
    </Card>
    {editing && <Modal open title="Adjustment corrective action" onClose={() => setEditing(null)} footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></>}>
      <Checkbox label="Mark this CAS adjustment for reversal" checked={marked} onChange={e => setMarked(e.target.checked)} />
      <Field label="Corrective action" required={marked}><Textarea rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></Field>
      {looksLikePatientDetails(note) && <Alert kind="warning">{PATIENT_DETAILS_WARNING}</Alert>}
    </Modal>}
  </div>;
}
