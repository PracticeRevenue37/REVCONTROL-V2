import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, Lock, UploadCloud, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { syncCrm } from "@/lib/crm";
import { friendlyDbError, useOrgContext } from "@/lib/onboarding";
import { AppShell, ErrorMsg, btn, btnOutline, inputCls } from "@/components/onboarding/ui";

const TITLE = "Upload center | RCM Audit Platform";
const DESC = "Securely upload your billing reports for your practice audit.";

export const Route = createFileRoute("/app/upload")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: UploadPage,
});

type ReportType = "payment_detail" | "charge_detail" | "ar_aging" | "denial_report" | "fee_schedule" | "staff_roster";

const CHECKLIST: { type: ReportType; label: string; required: boolean; detail: string }[] = [
  { type: "payment_detail", label: "Payment detail / 835 remittance", required: true, detail: "Last 12 months (minimum 6). Unlocks denials, underpayments and collections." },
  { type: "charge_detail", label: "Charge detail / 837P", required: true, detail: "Same period, with CPT, modifiers, ICD-10, provider and date of service. Unlocks NCCI, modifiers and E/M distribution." },
  { type: "ar_aging", label: "A/R aging by payer", required: true, detail: "Current." },
  { type: "denial_report", label: "Denial report", required: false, detail: "Optional." },
  { type: "fee_schedule", label: "Payer fee schedules", required: false, detail: "Optional. Unlocks commercial underpayments." },
  { type: "staff_roster", label: "Staff roster", required: false, detail: "Optional. Used for exclusion screening." },
];

const ALLOWED = [".csv", ".xlsx", ".xls", ".txt", ".835", ".837", ".edi", ".zip"];
const MAX = 50 * 1024 * 1024;

type FileError = { message?: string; rows?: { row: number | string; reason: string }[]; missing_fields?: string[] };
type FileRow = { id: string; original_name: string; created_at: string; row_count: number | null; status: string; error: FileError | string | null; detected_type: string | null };

const typeLabel = (t: string | null) => CHECKLIST.find((c) => c.type === t)?.label ?? t;

function parseErr(e: FileRow["error"]): FileError {
  if (!e) return {};
  if (typeof e === "string") {
    try { const p = JSON.parse(e); return typeof p === "object" && p ? p : { message: e }; } catch { return { message: e }; }
  }
  return e;
}

function downloadErrors(name: string, rows: { row: number | string; reason: string }[]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = ["row,reason", ...rows.map((r) => `${esc(r.row)},${esc(r.reason)}`)].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/\.[^.]+$/, "")}-errors.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function StatusChip({ f }: { f: FileRow }) {
  const map: Record<string, [string, string]> = {
    uploaded: ["Uploaded", "bg-muted text-muted-foreground"],
    parsing: ["Parsing", "bg-primary/10 text-primary"],
    needs_mapping: ["Needs mapping", "bg-amber-100 text-amber-800"],
    parsed: ["Ready", "bg-green-100 text-green-800"],
    failed: ["Failed", "bg-destructive/10 text-destructive"],
  };
  const [label, cls] = map[f.status] ?? [f.status, "bg-muted text-muted-foreground"];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium ${cls}`}>
      {f.status === "parsing" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {label}
    </span>
  );
}

function UploadPage() {
  const ctx = useOrgContext();
  const [signed, setSigned] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [reportType, setReportType] = useState<ReportType>("payment_detail");
  const [busy, setBusy] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [dialog, setDialog] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.rpc("has_signed_baa").then(({ data, error }) => {
      if (error) setError(friendlyDbError(error));
      setSigned(Boolean(data));
    });
  }, []);

  const orgId = ctx.state === "ready" ? ctx.orgId : null;

  const loadFiles = useCallback(async () => {
    if (!orgId) return;
    const { data, error } = await supabase.from("files").select("*").eq("org_id", orgId).order("created_at", { ascending: false });
    if (error) return setError(friendlyDbError(error));
    setFiles((data ?? []) as FileRow[]);
  }, [orgId]);

  useEffect(() => { if (signed) loadFiles(); }, [signed, loadFiles]);

  const pending = files.some((f) => f.status === "uploaded" || f.status === "parsing");
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(loadFiles, 5000);
    return () => clearInterval(t);
  }, [pending, loadFiles]);

  function processFile(fileId: string) {
    setFiles((fs) => fs.map((f) => (f.id === fileId ? { ...f, status: "parsing" } : f)));
    supabase.functions
      .invoke("parse-file", { body: { file_id: fileId } })
      .then(({ error }) => {
        if (error) setError(`We couldn't start processing this file. ${error.message ?? ""}`);
        loadFiles();
      });
  }

  async function handleFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setError(null);
    let firstUpload = files.length === 0;
    for (const file of Array.from(list)) {
      const ext = "." + (file.name.split(".").pop() ?? "").toLowerCase();
      if (!file.name.includes(".") || !ALLOWED.includes(ext)) {
        setError(`"${file.name}" isn't a supported file type. Please use ${ALLOWED.join(", ")}.`);
        continue;
      }
      if (file.size > MAX) {
        setError(`"${file.name}" is larger than 50 MB. Please split it or send a zip file.`);
        continue;
      }
      setBusy(file.name);
      const org = await supabase.rpc("my_org_id");
      if (org.error || !org.data) {
        setError(org.error ? friendlyDbError(org.error) : "Your account isn't linked to a practice yet.");
        break;
      }
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${org.data}/${crypto.randomUUID()}-${safe}`;
      const up = await supabase.storage.from("uploads").upload(path, file);
      if (up.error) {
        setError(`We couldn't upload "${file.name}". ${friendlyDbError(up.error)}`);
        continue;
      }
      const reg = await supabase.rpc("register_file", { p_storage_path: path, p_original_name: file.name, p_report_type: reportType });
      if (reg.error) setError(`"${file.name}" was uploaded but couldn't be registered. ${friendlyDbError(reg.error)}`);
      else {
        const d: any = reg.data;
        const fileId = typeof d === "string" ? d : d?.id ?? d?.file_id ?? (Array.isArray(d) ? d[0]?.id ?? d[0]?.file_id : null);
        if (firstUpload) { firstUpload = false; syncCrm(); }
        if (fileId) processFile(fileId);
      }
    }
    setBusy(null);
    if (inputRef.current) inputRef.current.value = "";
    loadFiles();
  }

  if (ctx.state === "loading" || signed === null) return <AppShell><p className="text-lg text-muted-foreground">Loading…</p></AppShell>;
  if (ctx.state === "error") return <AppShell><ErrorMsg msg={ctx.message} /></AppShell>;
  if (ctx.role === "sales")
    return <AppShell><ErrorMsg msg="This page is only available to practice users." /></AppShell>;

  const uploadedTypes = new Set(files.map((f) => f.detected_type).filter(Boolean));

  return (
    <AppShell>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Upload center</h1>
          <p className="mt-2 text-lg text-muted-foreground">Upload your billing reports so we can run your audit.</p>
        </div>
        <button className={btnOutline} onClick={() => setDialog(true)}>Connect my system</button>
      </div>

      <div className="mt-6"><ErrorMsg msg={error} /></div>

      {!signed ? (
        <div className="mt-6 flex flex-col items-center rounded-lg border border-border bg-muted p-10 text-center">
          <Lock className="h-10 w-10 text-muted-foreground" aria-hidden />
          <p className="mt-3 text-lg font-semibold">Please sign the BAA before uploading any files</p>
          <Link to="/app/baa" className={`${btn} mt-5`}>Go to the BAA</Link>
        </div>
      ) : (
        <>
          <section className="mt-8 rounded-lg border border-border p-6">
            <h2 className="text-2xl font-semibold">What to upload</h2>
            <ol className="mt-4 space-y-3">
              {CHECKLIST.map((c, i) => {
                const done = uploadedTypes.has(c.type);
                return (
                  <li key={c.type} className="flex gap-3">
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm ${done ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                      {done ? <Check className="h-4 w-4" /> : i + 1}
                    </span>
                    <div>
                      <p className="font-semibold">
                        {c.label}{" "}
                        <span className={`ml-1 rounded px-1.5 py-0.5 text-xs font-medium ${c.required ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                          {c.required ? "Required" : "Optional"}
                        </span>
                      </p>
                      <p className="text-sm text-muted-foreground">{c.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="mt-6 rounded-lg border border-border p-6">
            <label className="block max-w-md">
              <span className="mb-1 block text-sm font-medium">Which report are you uploading?</span>
              <select className={inputCls} value={reportType} onChange={(e) => setReportType(e.target.value as ReportType)}>
                {CHECKLIST.map((c) => <option key={c.type} value={c.type}>{c.label}</option>)}
              </select>
            </label>
            <div
              role="button"
              tabIndex={0}
              onClick={() => !busy && inputRef.current?.click()}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") inputRef.current?.click(); }}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) handleFiles(e.dataTransfer.files); }}
              className={`mt-5 flex cursor-pointer flex-col items-center rounded-lg border-2 border-dashed p-10 text-center ${drag ? "border-primary bg-primary/5" : "border-border"}`}
            >
              {busy ? <Loader2 className="h-10 w-10 animate-spin text-primary" /> : <UploadCloud className="h-10 w-10 text-primary" />}
              <p className="mt-3 text-lg font-semibold">{busy ? `Uploading ${busy}…` : "Drag files here or click to browse"}</p>
              <p className="mt-1 text-sm text-muted-foreground">{ALLOWED.join(" ")} · up to 50 MB each</p>
              <input ref={inputRef} type="file" multiple hidden accept={ALLOWED.join(",")} onChange={(e) => handleFiles(e.target.files)} />
            </div>
          </section>

          <section className="mt-6 rounded-lg border border-border p-6">
            <h2 className="text-2xl font-semibold">Your files</h2>
            {files.length === 0 ? (
              <p className="mt-3 text-muted-foreground">No files uploaded yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {files.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">
                        {f.original_name}
                        {f.detected_type && (
                          <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">{typeLabel(f.detected_type)}</span>
                        )}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {new Date(f.created_at).toLocaleString()}
                        {f.row_count != null && ` · ${f.row_count.toLocaleString()} rows`}
                      </p>
                      {(() => {
                        const e = parseErr(f.error);
                        return (
                          <>
                            {f.status === "needs_mapping" && (
                              <p className="mt-1 text-sm text-amber-800">
                                Some columns were not recognized: {(e.missing_fields ?? []).join(", ")}
                              </p>
                            )}
                            {e.message && <p className="mt-1 text-sm text-muted-foreground">{e.message}</p>}
                            {Array.isArray(e.rows) && e.rows.length > 0 && (
                              <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
                                <span>{e.rows.length.toLocaleString()} rows could not be read</span>
                                <button className="font-medium text-primary underline" onClick={() => downloadErrors(f.original_name, e.rows!)}>
                                  Download error list
                                </button>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                    <div className="flex items-center gap-3">
                      {(f.status === "uploaded" || f.status === "failed") && (
                        <button className={btnOutline} onClick={() => processFile(f.id)}>Process again</button>
                      )}
                      <StatusChip f={f} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4" onClick={() => setDialog(false)}>
          <div role="dialog" aria-modal="true" className="relative w-full max-w-md rounded-lg bg-background p-6 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <button aria-label="Close" className="absolute right-4 top-4 text-muted-foreground" onClick={() => setDialog(false)}><X className="h-5 w-5" /></button>
            <h2 className="text-xl font-semibold">We'll do it for you – book a guided export session</h2>
            <p className="mt-3 text-muted-foreground">Booking is coming soon. Our team will help you export the right reports from your system.</p>
            <div className="mt-6 flex justify-end"><button className={btn} onClick={() => setDialog(false)}>Close</button></div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
