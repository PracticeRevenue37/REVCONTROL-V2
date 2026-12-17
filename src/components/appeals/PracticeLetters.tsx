import { useState } from "react";
import { errorText, invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { APPEAL_TEMPLATE_CATEGORIES, LETTER_LABELS, type LetterCategory } from "@/lib/appeals/letters";
import { CERTIFIED_REVIEWER_LABEL } from "@/lib/reviewer-certifications";
import { Alert, Badge, Button, Card, Field, Loadable, Modal, Select, Textarea } from "@/components/ui";
import { CorrespondenceModal } from "./CorrespondenceModal";
import type { Correspondence } from "@/lib/appeals/correspondence";
import { appealPayerLabel } from "@/lib/appeals/export";
type Row = { appeal_id: string; status: string; letter_category: LetterCategory; has_letter: boolean; claim_ref: string | null; payer: string; reviewed_by_certified: boolean };
export function PracticeLetters({ orgId }: { orgId: string }) {
  const [offset, setOffset] = useState(0);
  const state = useAsync(() => rpc<{ rows: Row[]; total: number }>("appeal_letters_0186", { p_org: orgId, p_offset: offset, p_limit: 50 }), [orgId, offset]);
  const [editor, setEditor] = useState<{ id: string; text: string; category: LetterCategory; editable: boolean } | null>(null);
  const [downloadRow, setDownloadRow] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setMsg(null); try { await fn(); } catch (e) { setMsg({ kind: "error", text: errorText(e) }); } finally { setBusy(false); } };
  const edit = (row: Row) => run(async () => {
    const res = await invoke<{ letter_text: string; letter_category: LetterCategory; editable: boolean; letter_unavailable?: boolean }>("appeals", { action: "get_letter", appeal_id: row.appeal_id });
    if (res.letter_unavailable) {
      setMsg({ kind: "error", text: "This letter no longer matches its claim data. Ask your review team to regenerate it before viewing." });
      return;
    }
    setEditor({ id: row.appeal_id, text: res.letter_text, category: res.letter_category, editable: res.editable });
  });
  const save = () => { if (!editor) return; return run(async () => {
    await invoke("appeals", { action: "save_edit", appeal_id: editor.id, text: editor.text, letter_category: editor.category });
    setEditor(null); await state.reload(true); setMsg({ kind: "success", text: "Draft letter saved." });
  }); };
  const download = (correspondence: Record<string, Correspondence>) => { if (!downloadRow) return; const row = downloadRow; return run(async () => {
    const file = await invoke<{ filename: string; mime: string; base64: string }>("appeals", { action: "download", appeal_ids: [row.appeal_id], correspondence });
    const bytes = Uint8Array.from(atob(file.base64), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: file.mime }));
    const a = document.createElement("a"); a.href = url; a.download = file.filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloadRow(null); setMsg({ kind: "success", text: "Letter downloaded." });
  }); };
  return <div className="space-y-4">
    {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    <Loadable state={state}>{page => <>
      {page.rows.length === 0 && <Alert kind="info">No appeal letters have been prepared by your review team yet.</Alert>}
      {page.rows.map(row => <Card key={row.appeal_id} title={<span className="break-normal whitespace-normal">{appealPayerLabel(row.payer)} · {row.claim_ref ?? "Claim"}</span>}>
        <div className="flex flex-wrap items-center gap-3"><Badge>{row.status}</Badge><span>{LETTER_LABELS[row.letter_category]}</span>{row.reviewed_by_certified && <Badge tone="green">{CERTIFIED_REVIEWER_LABEL}</Badge>}</div>
        <div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" disabled={busy} onClick={() => edit(row)}>{row.status === "draft" ? "Edit draft letter" : "View letter"}</Button><Button disabled={!row.has_letter || busy} onClick={() => setDownloadRow(row)}>Download letter</Button></div>
      </Card>)}
      <div className="flex flex-wrap items-center gap-3"><Button variant="secondary" disabled={offset === 0 || busy} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</Button><span>{page.total ? `${offset + 1}–${offset + page.rows.length} of ${page.total}` : "0 letters"}</span><Button variant="secondary" disabled={offset + 50 >= page.total || busy} onClick={() => setOffset(offset + 50)}>Next</Button></div>
    </>}</Loadable>
    {editor && <Modal open title={editor.editable ? "Edit draft appeal letter" : "Appeal letter"} onClose={() => setEditor(null)} footer={<><Button variant="secondary" onClick={() => setEditor(null)}>Close</Button>{editor.editable && <Button loading={busy} onClick={save}>Save draft</Button>}</>}>
      <Field label="Letter template"><Select value={editor.category} disabled={!editor.editable} onChange={e => setEditor({ ...editor, category: e.target.value as LetterCategory })} options={APPEAL_TEMPLATE_CATEGORIES.map(c => [c, LETTER_LABELS[c]])} /></Field>
      <Field label="Letter wording"><Textarea rows={18} minLength={200} maxLength={8000} readOnly={!editor.editable} value={editor.text} onChange={e => setEditor({ ...editor, text: e.target.value })} /></Field>
    </Modal>}
    {downloadRow && <CorrespondenceModal orgId={orgId} letters={[{ id: downloadRow.appeal_id, payer: downloadRow.payer }]} onClose={() => setDownloadRow(null)} onDownload={download} />}
  </div>;
}
