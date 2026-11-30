import { useMemo, useRef, useState } from "react";
import { Download, FileUp, RefreshCw, ShieldCheck } from "lucide-react";
import { Alert, Badge, Button, Field, Input, Loadable, Modal, Select, Stat } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { errorText, invoke, rpc, safeFileName } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { securityRequest } from "@/lib/security-client";
import { downloadCsv } from "@/lib/csv";
import { usdCents } from "@/lib/format";
import type { ClaimLine, ScrubClaim, ScrubSummary } from "@/lib/claims/types";

const labels: Record<string, string> = {
  unchecked: "Unchecked",
  needs_fix: "Needs correction",
  incomplete: "Not fully evaluated",
  ready: "Ready",
  submitted: "Marked submitted",
};
export function ClaimScrubber({ orgId }: { orgId: string }) {
  const { ctx } = useAuth();
  const canUpload =
    (ctx?.role === "practice_owner" || ctx?.role === "practice_member") && ctx.org_id === orgId;
  const baa = useAsync(() => (canUpload ? rpc<boolean>("has_signed_baa") : Promise.resolve(true)), [canUpload, orgId]);
  const open = useAsync(() => (canUpload ? rpc<boolean>("uploads_open") : Promise.resolve(true)), [canUpload, orgId]);
  const uploadBlockedReason =
    baa.data === false
      ? "Please sign the BAA before uploading any files."
      : open.data === false
        ? "Uploads open soon — our team will contact you to schedule your audit."
        : undefined;
  const list = useAsync(() => rpc<ScrubClaim[]>("scrub_worklist", { p_org: orgId }), [orgId]);
  const summary = useAsync(() => rpc<ScrubSummary>("scrub_summary", { p_org: orgId }), [orgId]);
  const [filter, setFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null),
    [edit, setEdit] = useState<ScrubClaim | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const shown = useMemo(
    () =>
      (list.data ?? []).filter(
        (c) =>
          (filter === "all" || c.status === filter) &&
          `${c.claim_ref} ${c.payer}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [list.data, filter, search],
  );
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
      await Promise.all([list.reload(true), summary.reload(true)]);
    } catch (e) {
      setMessage({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const upload = async (f: File) =>
    run(async () => {
      await securityRequest("upload");
      const batch = await rpc<string>("start_upload_batch", { p_files: 1, p_bytes: f.size });
      const path = `${orgId}/${batch}/${crypto.randomUUID()}-${safeFileName(f.name)}`;
      const up = await supabase.storage.from("uploads").upload(path, f, { upsert: false });
      if (up.error)
        throw new Error("Upload unavailable. Check the BAA and practice upload permissions.");
      let id: string;
      try {
        id = await rpc<string>("register_scrub_file", {
          p_storage_path: path,
          p_original_name: f.name,
          p_report_type: /\.csv$/i.test(f.name) ? "charge_detail" : "837P",
          p_size_bytes: f.size,
        });
      } catch (e) {
        await supabase.storage.from("uploads").remove([path]);
        throw e;
      }
      await invoke("claim-scrubber", { action: "process", org_id: orgId, file_id: id });
      setMessage({
        kind: "success",
        text: "Claims checked. Review all unresolved and unavailable checks.",
      });
    });
  const action = (c: ScrubClaim, action: string) =>
    run(async () => {
      await invoke("claim-scrubber", {
        action,
        org_id: orgId,
        claim_id: c.id,
        revision: c.revision,
      });
    });
  const exportRows = () =>
    run(async () => {
      const data = await invoke<{ rows: Record<string, unknown>[] }>("claim-scrubber", {
        action: "export",
        org_id: orgId,
        ids: shown.map((c) => c.id),
      });
      downloadCsv("revcontrol-claim-corrections.csv", data.rows, [
        "claim_ref",
        "payer",
        "line_no",
        "rule",
        "reason",
        "suggested_correction",
        "risk_score",
        "revision",
      ]);
    });
  return (
    <div className="space-y-5">
      <Loadable state={summary}>
        {(s) => (
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat
              label="Estimated denials prevented"
              value={usdCents(s.estimated)}
              hint={`Week of ${s.week_start} · ${s.eligible_claims} eligible claims`}
            />
            <Stat
              label="Corrected and marked submitted"
              value={String(s.fixed_submitted)}
              hint="Not confirmed payer outcomes"
            />
            <Stat
              label="Claims in worklist"
              value={String(list.data?.length ?? 0)}
              hint="Risk index, not denial probability"
            />
          </div>
        )}
      </Loadable>
      <p className="text-sm text-muted-foreground">
        Rules-only screening · 0–100 priority index · missing references never mean clear. Estimated
        prevention uses matching own-practice 835 history, not proven recoveries.
      </p>
      {message && <Alert kind={message.kind}>{message.text}</Alert>}
      <div className="flex flex-wrap items-center gap-3 border-b border-border pb-4">
        <Input
          aria-label="Search claims"
          placeholder="Payer or masked claim"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          aria-label="Claim status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          options={[["all", "All claims"], ...Object.entries(labels)]}
        />
        {canUpload ? (
          <>
            <Button
              variant="secondary"
              disabled={busy || baa.data !== true || open.data !== true}
              hint={busy ? undefined : uploadBlockedReason}
              onClick={() => file.current?.click()}
            >
              <FileUp className="h-4 w-4" />
              Upload unsubmitted claims
            </Button>
            <input
              ref={file}
              type="file"
              className="hidden"
              accept=".csv,.837,.edi,.x12,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = "";
              }}
            />
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            Only practice users can upload unsubmitted claims. Sign in as a practice owner or member
            to upload.
          </p>
        )}
        <Button
          variant="secondary"
          disabled={busy || !shown.length}
          hint={busy ? undefined : "No corrections to export"}
          onClick={exportRows}
        >
          <Download className="h-4 w-4" />
          Export corrections
        </Button>
        <Button
          variant="ghost"
          aria-label="Refresh claims"
          title="Refresh claims"
          disabled={busy}
          onClick={() => run(async () => {})}
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>
      <Loadable state={list}>
        {() =>
          shown.length === 0 ? (
            <p className="py-10 text-center text-muted-foreground">
              {(list.data ?? []).length === 0
                ? canUpload
                  ? "No unsubmitted claims yet — upload an 837P file to start"
                  : "No unsubmitted claims yet — a practice owner or member uploads 837P or charge detail files from their Claim scrubber."
                : "No claims in this view."}
            </p>
          ) : (
            <div className="space-y-3">
              {shown.map((c) => (
                <article key={c.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="grid gap-4 lg:grid-cols-[180px_1fr_200px]">
                    <div>
                      <div className="text-2xl font-semibold">
                        {Number(c.score).toFixed(0)}
                        <span className="text-sm text-muted-foreground"> / 100</span>
                      </div>
                      <Badge
                        tone={
                          c.status === "needs_fix" ? "red" : c.status === "ready" ? "green" : "gray"
                        }
                      >
                        {labels[c.status]}
                      </Badge>
                      <h2 className="mt-2 font-semibold">Claim {c.claim_ref}</h2>
                      <p className="text-sm">{c.payer || "Payer not mapped"}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.dos} · Revision {c.revision}
                      </p>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold">Top reasons</h3>
                      <ul className="mt-2 space-y-2 text-sm">
                        {c.top_reasons.length ? (
                          c.top_reasons.map((f) => (
                            <li key={`${f.key}:${f.line_no}`}>
                              <span className="font-medium">+{Number(f.points).toFixed(1)}</span> ·{" "}
                              {f.title}
                              {f.line_no > 0 ? ` · Line ${f.line_no}` : ""}
                            </li>
                          ))
                        ) : (
                          <li>No positive risk factors. Check evaluation coverage below.</li>
                        )}
                      </ul>
                      <details className="mt-3 text-sm">
                        <summary className="cursor-pointer font-medium">
                          Line fixes and evaluation coverage
                        </summary>
                        <div className="mt-3 space-y-3">
                          {c.factors.map((f) => (
                            <div key={`${f.key}:${f.line_no}`}>
                              <strong>
                                {f.line_no ? `Line ${f.line_no} · ` : ""}
                                {f.title}
                              </strong>
                              <p>{f.fix}</p>
                              {f.evidence && (
                                <p className="text-xs text-muted-foreground">
                                  {Object.entries(f.evidence)
                                    .map(([k, v]) => `${k}: ${String(v)}`)
                                    .join(" · ")}
                                </p>
                              )}
                            </div>
                          ))}
                          <ul className="border-t border-border pt-3">
                            {c.coverage.map((v, i) => (
                              <li key={i}>
                                {v.check}: <strong>{v.status}</strong>
                                {v.reason ? ` · ${v.reason}` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </details>
                    </div>
                    <div className="flex flex-wrap items-start gap-2 lg:flex-col">
                      <Button
                        variant="secondary"
                        disabled={busy || c.status === "submitted"}
                        hint={busy ? undefined : "Already submitted"}
                        onClick={() => setEdit(c)}
                      >
                        Correct lines
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy || c.status === "submitted"}
                        hint={busy ? undefined : "Already submitted"}
                        onClick={() => action(c, "recheck")}
                      >
                        <RefreshCw className="h-4 w-4" />
                        Recheck
                      </Button>
                      <Button
                        disabled={busy || c.status !== "ready"}
                        hint={busy ? undefined : "Fix the flagged lines first"}
                        onClick={() => action(c, "submit")}
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Mark submitted
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )
        }
      </Loadable>
      {(ctx?.role === "admin" || ctx?.role === "coder") && <PolicyEditor orgId={orgId} run={run} />}
      {edit && (
        <Correction
          claim={edit}
          busy={busy}
          onClose={() => setEdit(null)}
          onSave={(lines) =>
            run(async () => {
              await invoke("claim-scrubber", {
                action: "correct",
                org_id: orgId,
                claim_id: edit.id,
                revision: edit.revision,
                pos: edit.pos,
                lines,
              });
              setEdit(null);
            })
          }
        />
      )}
    </div>
  );
}
function Correction({
  claim,
  busy,
  onClose,
  onSave,
}: {
  claim: ScrubClaim;
  busy: boolean;
  onClose: () => void;
  onSave: (lines: unknown[]) => void;
}) {
  const [lines, setLines] = useState<(ClaimLine & { auth_number: string; auth_action: string })[]>(
    claim.lines.map((l) => ({ ...l, auth_number: "", auth_action: "keep" })),
  );
  const update = (i: number, patch: Partial<(typeof lines)[number]>) =>
    setLines((prev) => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <Modal open title={`Correct claim ${claim.claim_ref}`} onClose={onClose} wide>
      <div className="space-y-4">
        {lines.map((l, i) => (
          <div key={l.line_no} className="border-b border-border pb-4">
            <h3 className="mb-2 font-semibold">Line {l.line_no}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="CPT / HCPCS">
                <Input value={l.cpt} onChange={(e) => update(i, { cpt: e.target.value })} />
              </Field>
              <Field label="Units">
                <Input
                  type="number"
                  value={l.units}
                  onChange={(e) => update(i, { units: Number(e.target.value) })}
                />
              </Field>
              <Field label="Modifiers">
                <Input
                  value={l.modifiers.join(" ")}
                  onChange={(e) =>
                    update(i, { modifiers: e.target.value.split(/[ ,;]+/).filter(Boolean) })
                  }
                />
              </Field>
              <Field label="Diagnoses">
                <Input
                  value={l.icd10.join(" ")}
                  onChange={(e) =>
                    update(i, { icd10: e.target.value.split(/[ ,;]+/).filter(Boolean) })
                  }
                />
              </Field>
              <Field label="Service date">
                <Input
                  type="date"
                  value={l.dos}
                  onChange={(e) => update(i, { dos: e.target.value })}
                />
              </Field>
              <Field
                label={l.auth_present ? "Authorization on file (masked)" : "Authorization number"}
              >
                <Input
                  value={l.auth_number}
                  onChange={(e) =>
                    update(i, {
                      auth_number: e.target.value,
                      auth_action: e.target.value ? "replace" : "keep",
                    })
                  }
                />
              </Field>
            </div>
          </div>
        ))}
        <Button disabled={busy} onClick={() => onSave(lines)}>
          Save corrections and recheck
        </Button>
      </div>
    </Modal>
  );
}
function PolicyEditor({
  orgId,
  run,
}: {
  orgId: string;
  run: (fn: () => Promise<void>) => Promise<void>;
}) {
  const payers = useAsync(async () => {
    const r = await supabase.from("payers").select("id,name").eq("org_id", orgId);
    if (r.error) throw new Error("Payers unavailable");
    return r.data;
  }, [orgId]);
  const [payer, setPayer] = useState(""),
    [cpt, setCpt] = useState(""),
    [auth, setAuth] = useState(false),
    [days, setDays] = useState(0),
    [effective, setEffective] = useState(""),
    [source, setSource] = useState("");
  return (
    <details className="border-t border-border pt-4">
      <summary className="cursor-pointer font-semibold">Documented payer policies</summary>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Payer">
          <Select
            value={payer}
            onChange={(e) => setPayer(e.target.value)}
            placeholder="Choose payer"
            options={(payers.data ?? []).map((p) => [p.id, p.name])}
          />
        </Field>
        <Field label="CPT">
          <Input value={cpt} onChange={(e) => setCpt(e.target.value)} />
        </Field>
        <Field label="Filing limit in days">
          <Input type="number" value={days} onChange={(e) => setDays(Number(e.target.value))} />
        </Field>
        <Field label="Effective date">
          <Input type="date" value={effective} onChange={(e) => setEffective(e.target.value)} />
        </Field>
        <Field label="Policy source / reference">
          <Input value={source} onChange={(e) => setSource(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={auth} onChange={(e) => setAuth(e.target.checked)} />
          Authorization required
        </label>
        <Button
          onClick={() =>
            run(async () => {
              await rpc("scrub_set_policy", {
                p_org: orgId,
                p_payer: payer,
                p_cpt: cpt.toUpperCase(),
                p_auth: auth,
                p_days: days,
                p_effective: effective,
                p_expires: null,
                p_source: source,
              });
            })
          }
        >
          Save verified policy
        </Button>
      </div>
    </details>
  );
}
