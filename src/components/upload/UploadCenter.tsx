import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Link } from "@/lib/router-compat";
import { CheckCircle2, Circle, Plug } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  errorText,
  invoke,
  rateLimitSeconds,
  rpc,
  shouldPollUploads,
  startUploadBatch,
  uploadAndParse,
  uploadLimitMessage,
} from "@/lib/api";
import { useAsync, useInterval } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { downloadCsv } from "@/lib/csv";
import {
  ACCEPTED_EXT,
  BOOKING_URL,
  MAX_UPLOAD_BYTES,
  PM_SYSTEMS,
  UPLOAD_TYPES,
} from "@/lib/constants";
import { PM_GUIDES } from "@/data/pmGuides";
import {
  BEFORE_UPLOADING_RULE,
  DRAFT_SYSTEMS,
  EDI_PREFERENCE_RULE,
  STANDARD_EXPORT_RULE,
  checklistItemSource,
  normalizePmSystem,
  pmExportProfile,
} from "@/data/uploadHelp";
import { DraftExportHelp, ExportSourceBadge } from "./DraftExportHelp";
import { TemplatesDropdown } from "./TemplatesDropdown";
import { YourFilesList } from "./YourFilesList";
import { DetectedPayersCard } from "./DetectedPayersCard";
import type { DetectedProvider } from "@/lib/upload-files-view";
import { REPORT_TYPE_LABEL } from "@/lib/format";
import type { FileRow } from "@/types";
import {
  Alert,
  Button,
  Card,
  Input,
  Loadable,
  Modal,
  Select,
  Textarea,
} from "@/components/ui";
import { ProvidersEditor } from "@/components/practice/ProvidersEditor";
import { Dropzone } from "./Dropzone";
import { DataQualityPanel } from "@/components/quality/DataQuality";
import { activeUpload, uploadNameKey } from "@/lib/upload-checks";
import { FEE_SCHEDULE_UPLOAD_NOTE, UPLOAD_TEMPLATES } from "@/lib/upload-templates";
import { isSupplementalUpload } from "@/lib/supplemental-audit";

type ChecklistItem = {
  key: string;
  label: string;
  period: string;
  unlocks: string;
  required: boolean;
  done: boolean;
  types: string[];
};

/** onChange fires whenever the checklist changes, so a parent (the setup wizard) can refresh its own status. */
export function UploadCenter({
  compact,
  onChange,
  onOpenTemplates,
}: {
  compact?: boolean;
  onChange?: () => void;
  onOpenTemplates?: () => void;
}) {
  const { ctx } = useAuth();
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const templatesTriggerRef = useRef<HTMLDivElement | null>(null);
  const openTemplates = () => {
    if (onOpenTemplates) {
      onOpenTemplates();
      return;
    }
    templatesTriggerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTemplatesOpen(true);
  };
  const baa = useAsync(() => rpc<boolean>("has_signed_baa"), []);
  const open = useAsync(() => rpc<boolean>("uploads_open"), []);
  const checklist = useAsync(() => rpc<ChecklistItem[]>("upload_checklist"), []);
  const supplemental = useAsync(async () => {
    if (!ctx?.org_id || !ctx.is_test) return false;
    const { data, error } = await supabase.rpc("supplemental_audit_enabled" as never, { p_org: ctx.org_id } as never);
    if (error?.code === "PGRST202") return false;
    if (error) throw error;
    return data === true;
  }, [ctx?.org_id, ctx?.is_test]);
  const files = useAsync(async () => {
    if (!ctx?.org_id) return [];
    const { data, error } = await supabase
      .from("files")
      .select("*")
      .eq("org_id", ctx.org_id)
      .or("detected_type.is.null,detected_type.neq.chart_note")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data as FileRow[]).filter(activeUpload);
  }, [ctx?.org_id]);
  const checklistKey = JSON.stringify(checklist.data ?? null);
  useEffect(() => {
    if (checklist.data) onChange?.();
  }, [checklistKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [type, setType] = useState("auto");
  const [busy, setBusy] = useState<string[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [rateLimitedUntil, setRateLimitedUntil] = useState<number | null>(null);
  const [backoffStep, setBackoffStep] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [connect, setConnect] = useState(false);
  const [helpSystem, setHelpSystem] = useState<string | null>(null);
  const practiceSystem = useAsync(async () => {
    if (!ctx?.org_id) return null;
    const { data, error } = await supabase.from("organizations").select("pm_system").eq("id", ctx.org_id).single();
    if (error) throw error;
    return data?.pm_system as string | null;
  }, [ctx?.org_id]);
  const selectedSystem = normalizePmSystem(helpSystem ?? practiceSystem.data);
  const systemProfile = pmExportProfile(selectedSystem);
  const [addProvider, setAddProvider] = useState<{
    npi: string;
    name: string;
    fileId: string;
  } | null>(null);
  const [addingAllProviders, setAddingAllProviders] = useState(false);
  const [duplicate, setDuplicate] = useState<{
    name: string;
    resolve: (choice: "replace" | "keep" | "cancel") => void;
  } | null>(null);

  const rateLimited = rateLimitedUntil !== null && rateLimitedUntil > Date.now();
  useEffect(() => {
    if (!rateLimitedUntil) return;
    const ms = Math.max(0, rateLimitedUntil - Date.now());
    const t = setTimeout(() => {
      setRateLimitedUntil(null);
      setBackoffStep(0);
    }, ms);
    return () => clearTimeout(t);
  }, [rateLimitedUntil]);

  const applyRateBackoff = (error: unknown): boolean => {
    const fallbackSec = Math.min(3600, 60 * 2 ** backoffStep);
    const sec = rateLimitSeconds(error, fallbackSec);
    if (sec === null) return false;
    setRateLimitedUntil(Date.now() + sec * 1000);
    setBackoffStep((n) => Math.min(n + 1, 6));
    setErr(uploadLimitMessage(sec));
    return true;
  };

  const active = shouldPollUploads(files.data ?? [], busy.length, rateLimited);
  useInterval(
    () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      files.reload(true);
      checklist.reload(true);
    },
    3000,
    active,
  );

  const upload = async (list: File[], bad: string[]) => {
    setRejected(bad);
    setErr(null);
    if (!ctx?.org_id || !list.length) return;
    if (rateLimitedUntil && rateLimitedUntil > Date.now()) {
      setErr(uploadLimitMessage(Math.ceil((rateLimitedUntil - Date.now()) / 1000)));
      return;
    }
    let batchId: string;
    try {
      batchId = await startUploadBatch(list);
    } catch (e) {
      setErr(errorText(e));
      return;
    }
    setProgress({ done: 0, total: list.length });
    for (const f of list) {
      const { data: current, error: lookupError } = await supabase
        .from("files")
        .select("*")
        .eq("org_id", ctx.org_id);
      if (lookupError) {
        setErr("Could not check previous uploads. Please try again.");
        break;
      }
      // The locked server hash check owns duplicate decisions; browser metadata cannot prove retained content.
      const matches = (current ?? []).filter(
        (row) => activeUpload(row) && uploadNameKey(row.original_name) === uploadNameKey(f.name),
      );
      const choice = matches.length
        ? await new Promise<"replace" | "keep" | "cancel">((resolve) =>
            setDuplicate({ name: f.name, resolve }),
          )
        : "keep";
      setDuplicate(null);
      if (choice === "cancel") continue;
      setBusy((b) => [...b, f.name]);
      try {
        if (choice === "replace")
          throw new Error(
            "Replace is paused to protect payment and appeal history. Keep both files or contact support.",
          );
        const id = await uploadAndParse(ctx.org_id, f, type, batchId);
        if (/\.zip$/i.test(f.name)) {
          const { data: z } = await supabase
            .from("files")
            .select("status,error")
            .eq("id", id)
            .single();
          if (z?.error?.message)
            (z.status === "parsed" ? toast.success : toast.error)(`${f.name}: ${z.error.message}`);
        }
      } catch (e) {
        if (applyRateBackoff(e)) break;
        setErr(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setBusy((b) => b.filter((x) => x !== f.name));
        setProgress((p) => p && { ...p, done: p.done + 1 });
        files.reload(true);
        checklist.reload(true);
      }
    }
    setProgress(null);
  };
  const reparse = async (id: string) => {
    if (rateLimitedUntil && rateLimitedUntil > Date.now()) {
      setErr(uploadLimitMessage(Math.ceil((rateLimitedUntil - Date.now()) / 1000)));
      return;
    }
    setErr(null);
    await invoke("parse-file", { file_id: id }).catch((e) => {
      if (!applyRateBackoff(e)) setErr(errorText(e));
    });
    files.reload(true);
    checklist.reload(true);
  };
  const remove = async (f: FileRow) => {
    try {
      if (
        !(await rpc<boolean>("feature_enabled", {
          p_flag: "safe_file_archival",
          p_org: ctx?.org_id,
        }))
      )
        throw new Error(
          "File removal is paused to protect payments and appeal history. Contact support.",
        );
      const typed = prompt(
        `Archive ${f.original_name}? Files and financial records will be kept. Type the exact filename.`,
      );
      if (typed === null) return;
      if (typed !== f.original_name)
        throw new Error("The filename did not match. Nothing was archived.");
      const reason = prompt(
        "Reason: Practice request, Wrong practice, Duplicate or Other. Do not include patient details.",
      );
      if (reason === null) return;
      if (!reason.trim() || reason.length > 140)
        throw new Error("Enter a reason of 1–140 characters.");
      if (!["Practice request", "Wrong practice", "Duplicate", "Other"].includes(reason))
        throw new Error("Choose one of the listed reasons.");
      await rpc("archive_uploaded_file", { p_file: f.id, p_filename: typed, p_reason: reason });
      files.reload(true);
      checklist.reload(true);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  const errorList = async (f: FileRow) => {
    await rpc("log_event", {
      p_action: "view_file_errors",
      p_entity: "files",
      p_entity_id: f.id,
    }).catch(() => null);
    downloadCsv(
      `${f.original_name}-errors.csv`,
      (f.error?.rows ?? []).map((r) => ({ row: r.row, reason: r.reason })),
      ["row", "reason"],
    );
  };
  const addAllDetectedProviders = async (detected: DetectedProvider[]) => {
    if (!ctx?.org_id || ctx.role !== "practice_owner") return;
    setAddingAllProviders(true);
    setErr(null);
    try {
      const { data: existing, error: loadErr } = await supabase
        .from("providers")
        .select("npi")
        .eq("org_id", ctx.org_id);
      if (loadErr) throw loadErr;
      const existingNpis = new Set(
        ((existing ?? []) as { npi: string | null }[])
          .map((p) => (p.npi ?? "").trim())
          .filter(Boolean),
      );
      const toInsert = detected.filter((p) => p.validNpi && !existingNpis.has(p.npi));
      if (!toInsert.length) {
        toast.info("All detected providers with valid NPIs are already in your roster.");
        return;
      }
      const { data: orgRow } = await supabase
        .from("organizations")
        .select("specialty")
        .eq("id", ctx.org_id)
        .maybeSingle();
      const defaultSpecialty = (orgRow as { specialty?: string | null } | null)?.specialty || "Dermatology";
      let added = 0;
      for (const p of toInsert) {
        const res = await supabase.from("providers").insert({
          org_id: ctx.org_id,
          full_name: p.name || `Provider ${p.npi}`,
          npi: p.npi,
          specialty: defaultSpecialty,
          credential: "",
          active: true,
          is_billing: true,
        });
        if (!res.error) added += 1;
      }
      const skipped = detected.length - added;
      toast.success(
        skipped > 0
          ? `Added ${added} provider${added === 1 ? "" : "s"} (${skipped} skipped). Retry affected files to re-match.`
          : `Added ${added} provider${added === 1 ? "" : "s"}. Retry affected files to re-match.`,
      );
      files.reload(true);
      checklist.reload(true);
      onChange?.();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setAddingAllProviders(false);
    }
  };

  if (open.data === false)
    return (
      <Card title="Uploads open soon">
        <p className="text-sm">
          Our team will contact you to schedule your audit and notify you as soon as file uploads
          are ready.
        </p>
      </Card>
    );

  return (
    <div className="space-y-6">
      {baa.data === false && (
        <Alert kind="warning" title="Uploads are locked">
          Please <Link to="/app/baa">sign the Business Associate Agreement</Link> first.
        </Alert>
      )}
      <Card
        title="Upload checklist"
        subtitle="Items 1-3 are required for the Tier 1 audit; the rest unlock more findings."
        actions={
          !onOpenTemplates ? (
            <TemplatesDropdown
              open={templatesOpen}
              onOpenChange={setTemplatesOpen}
              triggerRef={templatesTriggerRef}
              supplementalEnabled={supplemental.data === true}
            />
          ) : undefined
        }
      >
        <div className="mb-3 max-w-sm">
          <label className="label" htmlFor="checklist-billing-system">Your billing system</label>
          <Select id="checklist-billing-system" value={selectedSystem} onChange={(e) => setHelpSystem(e.target.value)} options={PM_SYSTEMS} />
        </div>
        {systemProfile && (
          <div className="mb-4 rounded-md border border-border bg-muted/40 p-3 text-xs text-foreground space-y-1">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span><strong>Clearinghouse:</strong> {systemProfile.clearinghouse}</span>
              <span className="inline-flex items-center gap-1.5">
                <strong>Rejections:</strong> <ExportSourceBadge source={systemProfile.rejections} />
              </span>
              <span className="text-muted-foreground">Draft - steps may vary by version</span>
            </div>
            <p className="text-muted-foreground">{STANDARD_EXPORT_RULE} {BEFORE_UPLOADING_RULE}</p>
          </div>
        )}
        <p className="mb-3 text-xs text-muted-foreground">
          {EDI_PREFERENCE_RULE} If your PM system or clearinghouse can&apos;t export 835/837P files, use our spreadsheet template instead.
        </p>
        <Loadable state={checklist}>
          {(items) => (
            <ol className="divide-y divide-slate-100">
              {items.map((i, n) => {
                const source = checklistItemSource(selectedSystem, i.types);
                const hasTemplate = UPLOAD_TEMPLATES.some((t) => i.types.includes(t.type));
                return (
                <li key={i.key} className="flex items-start gap-3 py-3">
                  {i.done ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 flex-none text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 h-5 w-5 flex-none text-slate-300" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      <span>{n + 1}. {i.label}</span>
                      {i.required ? (
                        <span className="text-xs text-red-600">required</span>
                      ) : (
                        <span className="text-xs text-slate-400">optional</span>
                      )}
                      {source && <ExportSourceBadge source={source} />}
                      {hasTemplate && (
                        <button
                          type="button"
                          onClick={openTemplates}
                          className="text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
                        >
                          Template
                        </button>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {i.period} · unlocks {i.unlocks}
                    </div>
                    <DraftExportHelp system={selectedSystem} types={i.types} onConnect={() => setConnect(true)} />
                    {i.types.includes("fee_schedule") && (
                      <p className="mt-1 text-xs text-slate-600">{FEE_SCHEDULE_UPLOAD_NOTE}</p>
                    )}
                  </div>
                </li>
                );
              })}
            </ol>
          )}
        </Loadable>
      </Card>

      <DataQualityPanel key={(files.data ?? []).map((f) => `${f.id}:${f.status}`).join(",")} />
      <DetectedPayersCard
        key={`payers:${(files.data ?? []).map((f) => `${f.id}:${f.status}`).join(",")}`}
        onChange={() => {
          checklist.reload(true);
          onChange?.();
        }}
      />

      {!compact && !(DRAFT_SYSTEMS as readonly string[]).includes(selectedSystem) && <ExportHelp system={selectedSystem} />}

      <Card
        title="Upload files"
        actions={
          <Button variant="secondary" onClick={() => setConnect(true)}>
            <Plug className="h-4 w-4" />
            Connect my system
          </Button>
        }
      >
        <div className="mb-3 max-w-xs">
          <label className="label">Report type</label>
          <Select
            aria-label="Report type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            options={UPLOAD_TYPES.filter(t => supplemental.data === true || !isSupplementalUpload(t)).map((t) => [t, REPORT_TYPE_LABEL[t]] as [string, string])}
          />
        </div>
        <div data-tour="dropzone">
          <Dropzone
            onFiles={upload}
            accept={ACCEPTED_EXT}
            maxBytes={MAX_UPLOAD_BYTES}
            disabled={baa.data !== true}
          />
        </div>
        {progress && progress.total > 1 && (
          <p className="mt-3 text-sm font-medium" role="status">
            {progress.done} of {progress.total} processed
          </p>
        )}
        {busy.length > 0 && (
          <p className="mt-3 text-sm text-slate-500">Uploading {busy.join(", ")}...</p>
        )}
        {rejected.map((r) => (
          <div key={r} className="mt-2">
            <Alert kind="error">{r}</Alert>
          </div>
        ))}
        {err && (
          <div className="mt-2">
            <Alert kind="error">{err}</Alert>
          </div>
        )}
      </Card>

      <Card title="Your files">
        <Loadable state={files}>
          {(rows) => (
            <YourFilesList
              rows={rows}
              busyCount={busy.length}
              rateLimited={rateLimited}
              canRemove={ctx?.role === "practice_owner" || ctx?.role === "admin"}
              canAddProvider={ctx?.role === "practice_owner"}
              addingAllProviders={addingAllProviders}
              onRetry={reparse}
              onRemove={remove}
              onErrorList={errorList}
              onAddProvider={setAddProvider}
              onAddAllProviders={addAllDetectedProviders}
            />
          )}
        </Loadable>
      </Card>
      <ConnectModal open={connect} onClose={() => setConnect(false)} />
      <Modal
        open={!!duplicate}
        title="This looks like a file you already uploaded"
        onClose={() => duplicate?.resolve("cancel")}
        footer={
          <>
            <Button variant="secondary" onClick={() => duplicate?.resolve("cancel")}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={() => duplicate?.resolve("keep")}>
              Keep both
            </Button>
            <Button onClick={() => duplicate?.resolve("replace")}>Replace</Button>
          </>
        }
      >
        <p className="break-all">{duplicate?.name}</p>
        <p className="mt-2 text-sm">
          Replace imports the new file first and removes the previous upload only after it parses
          successfully.
        </p>
      </Modal>
      <Modal open={!!addProvider} onClose={() => setAddProvider(null)} title="Add provider" wide>
        {addProvider && (
          <ProvidersEditor
            prefill={addProvider}
            onChange={() => {
              const fileId = addProvider.fileId;
              setAddProvider(null);
              reparse(fileId);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function ExportHelp({ system }: { system: string }) {
  const { ctx } = useAuth();
  const help = useAsync(async () => {
    if (!ctx?.org_id) return { pm: null, rows: [] };
    const { data: org } = await supabase
      .from("organizations")
      .select("pm_system")
      .eq("id", ctx.org_id)
      .single();
    const { data } = await supabase.from("help_articles").select("pm_system,report_type,markdown");
    const rows = (data ?? []) as { pm_system: string; report_type: string; markdown: string }[];
    return { pm: org?.pm_system as string | null, rows };
  }, [ctx?.org_id]);
  const sys = PM_GUIDES[system] ? system : "Other";
  const guide = PM_GUIDES[sys];
  const custom = (help.data?.rows ?? []).filter((r) => r.pm_system === sys);
  return (
    <Card title="How to export your reports" subtitle={`Guide for ${sys} · Draft - steps may vary by version`}>
      <p className="mb-3 text-xs text-muted-foreground">
        {STANDARD_EXPORT_RULE} {BEFORE_UPLOADING_RULE}
      </p>
      <Loadable state={help}>
        {() => (
          <div className="grid gap-3 md:grid-cols-2">
            {guide.steps.map(([title, steps]) => (
              <details key={title} className="rounded-md border border-slate-200 p-3 text-sm">
                <summary className="cursor-pointer font-medium">{title}</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-600">
                  {steps.map((t) => <li key={t}>{t}</li>)}
                </ol>
              </details>
            ))}
            {custom.map((r) => (
                  <details
                    key={r.report_type}
                    className="rounded-md border border-slate-200 p-3 text-sm"
                  >
                    <summary className="cursor-pointer font-medium">
                      Saved vendor notes: {REPORT_TYPE_LABEL[r.report_type] ?? r.report_type}
                    </summary>
                    <div className="mt-2 whitespace-pre-line text-slate-600">
                      <p>Confirm these notes against the current export requirements above.</p>
                      {r.markdown.replace(/\*\*/g, "")}
                    </div>
                  </details>
                ))}
          </div>
        )}
      </Loadable>
      <p className="mt-3 text-sm text-slate-600">
        {guide.connect} Rather not export by hand? Use <strong>Connect my system</strong> above.
      </p>
    </Card>
  );
}

const OPTIONS: [string, string, string][] = [
  [
    "guided_session",
    "We'll do it for you",
    "Book a short screen-share and our team runs the exports with you.",
  ],
  [
    "clearinghouse_era",
    "Clearinghouse ERA feed",
    "Authorize us to receive a copy of your 835 files from your clearinghouse.",
  ],
  [
    "sftp",
    "Drop folder",
    "A secure folder where your system or clearinghouse drops nightly exports.",
  ],
  [
    "pm_api",
    "Direct PM/EHR connection",
    "An API connection to your PM system (coming; tell us which one you use).",
  ],
];
function ConnectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [opt, setOpt] = useState("guided_session");
  const [notes, setNotes] = useState("");
  const [extra, setExtra] = useState({ system: "", clearinghouse: "", contact: "" });
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    try {
      await rpc("request_system_connection", {
        p_option: opt,
        p_notes: [
          extra.system && `System: ${extra.system}`,
          extra.clearinghouse && `Clearinghouse: ${extra.clearinghouse}`,
          extra.contact && `IT contact: ${extra.contact}`,
          notes,
        ]
          .filter(Boolean)
          .join("\n"),
      });
      setDone(true);
      if (opt === "guided_session" && BOOKING_URL) window.open(BOOKING_URL, "_blank", "noopener");
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <Modal
      open={open}
      onClose={() => {
        setDone(false);
        onClose();
      }}
      title="Connect my system"
      footer={
        done ? (
          <Button
            onClick={() => {
              setDone(false);
              onClose();
            }}
          >
            Close
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit}>Send request</Button>
          </>
        )
      }
    >
      {done ? (
        <Alert kind="success">Thanks. Our team will contact you to set this up.</Alert>
      ) : (
        <div className="space-y-2">
          {err && <Alert kind="error">{err}</Alert>}
          {OPTIONS.map(([k, t, d]) => (
            <label
              key={k}
              className={`flex cursor-pointer gap-3 rounded-md border p-3 text-sm ${opt === k ? "border-brand-600 bg-brand-50" : "border-slate-200"}`}
            >
              <input type="radio" checked={opt === k} onChange={() => setOpt(k)} className="mt-1" />
              <span>
                <span className="font-medium">{t}</span>
                <br />
                <span className="text-slate-500">{d}</span>
              </span>
            </label>
          ))}
          {opt === "clearinghouse_era" && (
            <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">
              <p className="mb-2">
                In your clearinghouse (Availity, Waystar, Office Ally...), add UControl Billing as a{" "}
                <strong>secondary ERA recipient</strong>. We will send you the exact details.
              </p>
              <Input
                placeholder="Your clearinghouse name"
                value={extra.clearinghouse}
                onChange={(e) => setExtra({ ...extra, clearinghouse: e.target.value })}
              />
            </div>
          )}
          {opt === "sftp" && (
            <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">
              <p className="mb-2">
                We create a private secure folder just for your practice. Your system sends reports
                there each night and we read them automatically.
              </p>
              <Input
                placeholder="Who sets up exports (name and email)"
                value={extra.contact}
                onChange={(e) => setExtra({ ...extra, contact: e.target.value })}
              />
            </div>
          )}
          {(opt === "pm_api" || opt === "sftp") && (
            <Select
              value={extra.system}
              onChange={(e) => setExtra({ ...extra, system: e.target.value })}
              options={PM_SYSTEMS}
              placeholder="Your billing system"
            />
          )}
          <Textarea
            rows={2}
            placeholder="Anything we should know (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      )}
    </Modal>
  );
}
