import { useState } from "react";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateTime } from "@/lib/format";
import { COUNT_LABELS, REMOVAL_REASONS, noteProblem, receiptLines, type ReceiptData, type RemovalReason } from "@/lib/file-removal";
import { Alert, Badge, Button, Card, Input, Modal, Select, Textarea } from "@/components/ui";

type FileRow = { id: string; name: string };
type Preview = { blocked: boolean; message?: string; file_name: string; uploaded_at: string; fingerprint: string; counts: Record<string, number>; signature: string };
type Job = { id: string; status: string; error_code: string | null; reason: string; created_at: string; counts: Record<string, number> };

const STATUS: Record<string, { text: string; tone: "green" | "amber" | "red" }> = {
  queued: { text: "Queued — records not removed yet", tone: "amber" },
  storage_pending: { text: "Records removed — storage cleanup pending", tone: "amber" },
  completed: { text: "Removed", tone: "green" },
  blocked: { text: "Stopped — nothing removed", tone: "red" },
};

async function downloadReceipt(jobId: string) {
  const r = await rpc<ReceiptData>("admin_file_removal_receipt", { p_job: jobId });
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  receiptLines(r).forEach((line, i) => page.drawText(line.replace(/—/g, "-").replace(/’/g, "'"), { x: 56, y: 730 - i * 20, size: i === 0 ? 16 : 11, font, maxWidth: 500 }));
  const url = URL.createObjectURL(new Blob([await pdf.save()], { type: "application/pdf" }));
  Object.assign(document.createElement("a"), { href: url, download: `deletion-receipt-${r.receipt_id.slice(0, 8)}.pdf` }).click();
  URL.revokeObjectURL(url);
}

/** Admin-only "Remove file and its data". Shown only while the admin_file_removal switch is on; the database enforces everything. */
export function FileRemovalCard({ orgId, files }: { orgId: string; files: FileRow[] }) {
  const d = useAsync(async () => {
    const [{ data: flag }, { data: jobs }] = await Promise.all([
      supabase.from("feature_flags").select("enabled").eq("flag", "admin_file_removal").maybeSingle(),
      supabase.from("file_deletion_jobs").select("id,status,error_code,reason,created_at,counts").eq("org_id", orgId).order("created_at", { ascending: false }).limit(20),
    ]);
    return { on: flag?.enabled === true, jobs: (jobs ?? []) as Job[] };
  }, [orgId]);
  const [file, setFile] = useState<FileRow | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState<RemovalReason | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  if (!d.data?.on) return null;
  const close = () => { if (!busy) { setFile(null); setPreview(null); setTyped(""); setReason(""); setNote(""); } };
  const open = async (f: FileRow) => {
    setMsg(null); setFile(f); setPreview(null);
    try { setPreview(await rpc<Preview>("admin_file_removal_preview", { p_file: f.id })); }
    catch (e) { setFile(null); setMsg({ kind: "error", text: errorText(e) }); }
  };
  const problem = reason ? noteProblem(reason, note) : "Choose a reason.";
  const submit = async () => {
    if (!file || !preview || !reason) return;
    setBusy(true);
    try {
      const r = await rpc<{ blocked: boolean; message?: string }>("admin_file_removal_request",
        { p_file: file.id, p_signature: preview.signature, p_typed_name: typed, p_reason: reason, p_note: note.trim() || null });
      if (r.blocked) setMsg({ kind: "error", text: r.message! });
      else setMsg({ kind: "success", text: "Removal queued. It runs within a minute; the receipt is available once storage cleanup finishes." });
      setBusy(false); close(); d.reload(true);
    } catch (e) { setMsg({ kind: "error", text: errorText(e) }); setBusy(false); }
  };

  return (
    <Card title="Remove file and its data">
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <p className="mb-2 text-sm text-ink-muted">For deletion requests and wrong-practice uploads. Only files whose data is not shared with other files can be removed.</p>
      <ul className="divide-y text-sm">
        {files.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="break-all">{f.name}</span>
            <Button variant="danger" className="!py-1" onClick={() => open(f)}>Remove file and its data</Button>
          </li>
        ))}
        {files.length === 0 && <li className="py-2 text-ink-muted">No files.</li>}
      </ul>
      {d.data.jobs.length > 0 && <div className="mt-4 text-sm"><div className="font-medium">Removals</div>
        {d.data.jobs.map((j) => (
          <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
            <span>{dateTime(j.created_at)} · <Badge tone={STATUS[j.status]?.tone ?? "amber"}>{STATUS[j.status]?.text ?? j.status}</Badge>
              {j.error_code && <span className="ml-1 text-ink-muted">({j.error_code === "SHARED_DATA" ? "data became shared" : j.error_code === "STALE_PREVIEW" ? "data changed after preview" : "check changed"})</span>}</span>
            {j.status === "completed" && <Button className="!py-1" onClick={() => downloadReceipt(j.id).catch((e) => setMsg({ kind: "error", text: errorText(e) }))}>Deletion receipt</Button>}
          </div>))}
      </div>}

      <Modal open={!!file} onClose={close} title="Remove file and its data"
        footer={<><Button variant="secondary" disabled={busy} onClick={close}>Cancel</Button>
          {preview && !preview.blocked && <Button variant="danger" loading={busy} disabled={typed !== preview.file_name || !!problem}
            hint={typed !== preview.file_name ? "Type the file name exactly" : problem ?? undefined} onClick={submit}>Remove permanently</Button>}</>}>
        {!preview && <p className="text-sm">Checking the file…</p>}
        {preview?.blocked && <Alert kind="error">{preview.message}</Alert>}
        {preview && !preview.blocked && <div className="space-y-3 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-ink-muted">File</dt><dd className="break-all">{preview.file_name}</dd>
            <dt className="text-ink-muted">Uploaded</dt><dd>{dateTime(preview.uploaded_at)}</dd>
            <dt className="text-ink-muted">Fingerprint</dt><dd className="break-all font-mono text-xs">{preview.fingerprint}</dd>
          </dl>
          <div><div className="font-medium">Will be removed</div>
            <ul className="grid grid-cols-2 gap-1">{Object.entries(COUNT_LABELS).map(([k, l]) => <li key={k}>{l}: {preview.counts[k] ?? 0}</li>)}</ul>
            {(preview.counts.linked_reports ?? 0) > 0 && <p className="mt-1 text-ink-muted">Linked finished reports will show "Superseded — source file removed" and keep totals only.</p>}
          </div>
          <label className="block" htmlFor="fr-reason">Reason</label>
          <Select id="fr-reason" value={reason} onChange={(e) => setReason(e.target.value as RemovalReason)}>
            <option value="">Choose a reason</option>
            {REMOVAL_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
          <Textarea rows={2} aria-label="Note" maxLength={200} placeholder={reason === "other" ? "Short business note (required)" : "Short business note (optional)"} value={note} onChange={(e) => setNote(e.target.value)} />
          <label className="block" htmlFor="fr-typed">Type the file name to confirm</label>
          <Input id="fr-typed" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <p className="text-ink-muted">You will be asked for your authenticator code. This cannot be undone.</p>
        </div>}
      </Modal>
    </Card>
  );
}
