import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "@/lib/router-compat";
import { readUploadArchive } from "@/lib/upload-archive";
import { Download, FileArchive, RefreshCw, UploadCloud } from "lucide-react";
import { documentationProgress } from "@/lib/documentation-progress";
import { supabase } from "@/lib/supabase";
import { errorText, invoke, rpc, safeFileName, storageUploadError } from "@/lib/api";
import { useAsync, useInterval } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { downloadCsv } from "@/lib/csv";
import { date } from "@/lib/format";
import { Alert, Badge, Button, Card, Loadable, PageHeader, Table } from "@/components/ui";

type Enc = {
  encounter_id: string;
  claim_number?: string | null;
  dos: string;
  account: string;
  provider: string;
  codes: string;
  stratum: string;
  service_type: string;
  note_status: string;
  review_status: string;
};
type ListResp = { run_status: string; encounters: Enc[] };

const digits = (s: string) => s.replace(/\D/g, "");
/** File names with the account number and DOS match automatically (same rule as the server). */
function matches(name: string, e: Enc) {
  if (e.claim_number && name.toUpperCase().includes(e.claim_number.toUpperCase())) return true;
  const d = digits(name),
    acct = digits(e.account);
  if (!acct || !d.includes(acct)) return false;
  const [y, m, day] = e.dos.split("-");
  return [y + m + day, m + day + y].some((x) => d.replace(acct, "").includes(x));
}

/** Tier 2 sample: encounter list, CSV download, per-encounter note upload with match status (PRD 12.2, 9.2). */
export default function Tier2Sample() {
  const { runId } = useParams();
  const { ctx } = useAuth();
  const state = useAsync(
    () => invoke<ListResp>("tier2", { action: "list", run_id: runId }),
    [runId],
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const bulkInput = useRef<HTMLInputElement>(null);
  const one = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  // AI health gate: "unknown" until the check answers, so the button never enables early.
  const ai = useAsync(async () => {
    const r = await fetch("/api/public/health", { cache: "no-store" });
    return ((await r.json()) as { checks?: { ai?: string } }).checks?.ai ?? "unknown";
  }, []);
  const aiOk = ai.data === "ok";
  const aiWhy =
    ai.data === "not_configured"
      ? "AI key not configured"
      : ai.data === "degraded"
        ? "recent AI errors in the last hour"
        : ai.data === "down"
          ? "health snapshot unavailable"
          : "health check not answered";
  const status = state.data?.run_status;
  useInterval(() => state.reload(true), 4000, status === "running" || status === "awaiting_notes");
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void state.reload(true);
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [state.reload]);

  const put = async (name: string, data: Blob) => {
    if (!ctx?.org_id || !runId) throw new Error("Sign in again before uploading notes.");
    const path = `${ctx.org_id}/notes/${runId}/${crypto.randomUUID()}-${safeFileName(name)}`;
    const up = await supabase.storage.from("uploads").upload(path, data);
    if (up.error) throw new Error(storageUploadError(up.error));
    return { storage_path: path, original_name: name };
  };
  const uploadOne = async (file: File) => {
    if (!target) return;
    setBusy(target);
    setMsg(null);
    try {
      const f = await put(file.name, file);
      await invoke("tier2", { action: "ingest_note", encounter_id: target, ...f });
      state.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(null);
      setTarget(null);
    }
  };
  const uploadBulk = async (list: FileList) => {
    const encs = state.data?.encounters ?? [];
    setBusy("bulk");
    setMsg(null);
    try {
      const items: { name: string; data: Blob }[] = [];
      for (const f of Array.from(list)) {
        if (/\.zip$/i.test(f.name)) {
          const z = readUploadArchive(new Uint8Array(await f.arrayBuffer()));
          for (const member of z) {
            const base = member.name.split("/").pop();
            if (base && member.read && encs.some((e) => matches(base, e)))
              items.push({ name: base, data: new Blob([member.read().slice().buffer]) });
          }
        } else items.push({ name: f.name, data: f });
      }
      const files = [];
      for (const it of items) files.push(await put(it.name, it.data));
      const res = await invoke<{ results: { file: string; matched: boolean; reason?: string }[] }>(
        "tier2",
        { action: "ingest_bulk", run_id: runId, files },
      );
      const ok = res.results.filter((r) => r.matched && !r.reason).length;
      const bad = res.results.filter((r) => !r.matched || r.reason);
      setMsg({
        kind: bad.length ? "info" : "success",
        text: `${ok} note(s) matched and saved.${bad.length ? ` Not used: ${bad.map((b) => `${b.file} (${b.reason ?? "no match"})`).join("; ")}` : ""}`,
      });
      state.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const unavailable = async (e: Enc, v: boolean) => {
    try {
      await rpc("mark_note_unavailable", { p_encounter: e.encounter_id, p_unavailable: v });
      state.reload(true);
    } catch (x) {
      setMsg({ kind: "error", text: errorText(x) });
    }
  };
  const start = async () => {
    setBusy("start");
    setMsg(null);
    try {
      await invoke("chart-review", { action: "start", run_id: runId });
      state.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Documentation audit: chart notes"
        subtitle="We picked encounters at random, balanced by payer and visit type. Upload the chart note for each one."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => state.reload(true)}
              aria-label="Refresh chart review progress"
            >
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                downloadCsv(
                  "tier2-encounter-list.csv",
                  (state.data?.encounters ?? []).map((e) => ({
                    date_of_service: e.dos,
                    patient_account: e.account,
                    provider: e.provider,
                    codes: e.codes,
                    note_status: e.note_status,
                  })),
                )
              }
            >
              <Download className="h-4 w-4" />
              Download list (CSV)
            </Button>
          </>
        }
      />
      <Loadable state={state}>
        {({ run_status, encounters }) => {
          const waiting = encounters.filter((e) => e.note_status === "awaiting").length;
          const editable = run_status === "awaiting_notes";
          const progress = documentationProgress(encounters);
          return (
            <div className="space-y-6">
              {!editable && (
                <p role="status">
                  {progress.accepted} reviewed, {progress.failed} failed,{" "}
                  {progress.total - progress.reviewed} pending
                </p>
              )}
              {run_status === "running" && (
                <Alert
                  kind="info"
                  title={`Chart review in progress — ${progress.reviewed} of ${progress.total} processed`}
                >
                  Visits are reviewed one at a time in the background; you can leave this page. The
                  AI review runs first, then a certified coder verifies every finding. We'll email
                  you when the report is ready.
                </Alert>
              )}
              {run_status === "qa_pending" && (
                <Alert kind="info" title="Coder review in progress">
                  A certified coder is verifying the findings.
                </Alert>
              )}
              {run_status === "complete" && (
                <Alert kind="success" title="Report ready">
                  <Link to={`/app/audits/${runId}/report`}>
                    Open the documentation audit report
                  </Link>
                </Alert>
              )}
              {editable && (
                <Card
                  title="Upload notes"
                  subtitle="PDF (text), DOCX or TXT. For bulk upload, name files with the account number and date of service, e.g. ACCT1234_2026-05-18.pdf, or upload a ZIP."
                >
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => bulkInput.current?.click()} loading={busy === "bulk"}>
                      <FileArchive className="h-4 w-4" />
                      Upload many notes or a ZIP
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={start}
                      loading={busy === "start"}
                      disabled={waiting > 0 || !aiOk}
                      hint={
                        !aiOk
                          ? `AI review is unavailable right now — your notes are saved.${ctx?.role === "admin" ? ` (Admin: AI service ${ai.data ?? "checking"} — ${aiWhy}.)` : ""}`
                          : `${waiting} encounter(s) still need a note or "note unavailable"`
                      }
                    >
                      Start chart review
                    </Button>
                  </div>
                  <input
                    ref={bulkInput}
                    type="file"
                    multiple
                    hidden
                    accept=".pdf,.docx,.txt,.zip"
                    onChange={(e) => {
                      if (e.target.files?.length) uploadBulk(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <input
                    ref={one}
                    type="file"
                    hidden
                    accept=".pdf,.docx,.txt"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadOne(f);
                      e.target.value = "";
                    }}
                  />
                </Card>
              )}
              {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
              <div data-tour="tier2-table">
                <Card title={`Sampled encounters (${encounters.length})`}>
                  <Table
                    rows={encounters}
                    rowKey={(r) => r.encounter_id}
                    columns={[
                      { key: "dos", header: "Date of service", render: (r) => date(r.dos) },
                      { key: "account", header: "Patient account" },
                      { key: "provider", header: "Provider" },
                      { key: "codes", header: "Billed codes" },
                      {
                        key: "stratum",
                        header: "Group",
                        render: (r) => (
                          <span className="text-xs text-slate-500">
                            {r.stratum.replace(":", " · ").replace("_", " ")}
                          </span>
                        ),
                      },
                      {
                        key: "note",
                        header: "Note",
                        render: (r) =>
                          r.note_status === "uploaded" ? (
                            <Badge tone="green">Uploaded</Badge>
                          ) : r.note_status === "unavailable" ? (
                            <Badge tone="amber">Unavailable</Badge>
                          ) : (
                            <Badge>Needed</Badge>
                          ),
                      },
                      ...(editable
                        ? [
                            {
                              key: "act",
                              header: "",
                              render: (r: Enc) => (
                                <div className="flex flex-wrap gap-1">
                                  <Button
                                    variant="ghost"
                                    className="!px-2 !py-1 text-xs"
                                    loading={busy === r.encounter_id}
                                    onClick={() => {
                                      setTarget(r.encounter_id);
                                      setTimeout(() => one.current?.click(), 0);
                                    }}
                                  >
                                    <UploadCloud className="h-3 w-3" />
                                    Upload
                                  </Button>
                                  {r.note_status !== "unavailable" ? (
                                    <Button
                                      variant="ghost"
                                      className="!px-2 !py-1 text-xs"
                                      onClick={() => unavailable(r, true)}
                                    >
                                      Not available
                                    </Button>
                                  ) : (
                                    <Button
                                      variant="ghost"
                                      className="!px-2 !py-1 text-xs"
                                      onClick={() => unavailable(r, false)}
                                    >
                                      Undo
                                    </Button>
                                  )}
                                </div>
                              ),
                            },
                          ]
                        : []),
                    ]}
                  />
                </Card>
              </div>
            </div>
          );
        }}
      </Loadable>
    </div>
  );
}
