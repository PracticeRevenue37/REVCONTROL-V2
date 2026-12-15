import { TestBadge } from "@/components/ui/TestBadge";
import { partialLabel } from "@/lib/run-partial";
import { FREE_FEATURES, PLAN_LABEL, planOf, type Plan } from "@/lib/plans";
import { canRemoveSummitDemo } from "@/lib/summit-demo";
import { canCancelTier2 } from "@/lib/exclusions";
import { ensureStepUp } from "@/lib/security-client";
import { useState } from "react";
import { UploadLimitsCard } from "@/components/admin/UploadLimitsCard";
import { RecoveryLimitsCard } from "@/components/admin/RecoveryLimitsCard";
import { Link, useParams } from "@/lib/router-compat";
import { ExternalLink } from "lucide-react";
import { downloadProtected, errorText, invoke, rpc } from "@/lib/api";
import { securityRequest } from "@/lib/security-client";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { BAA_VERSION } from "@/lib/constants";
import { currentBaa } from "@/lib/baa-current";
import { AlertCentre } from "@/components/monitoring/Trends";
import {
  ENGINE_LABEL,
  LEAD_STATUS_LABEL,
  REPORT_TYPE_LABEL,
  RUN_STATUS_LABEL,
  dateTime,
  formatBaaDateTime,
  usd,
} from "@/lib/format";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  Loadable,
  Modal,
  PageHeader,
  Select,
  Table,
  Textarea,
} from "@/components/ui";

type Detail = {
  org: {
    name: string;
    is_test: boolean;
    lead_status: string;
    created_at: string;
    crm_lead_id: string | null;
    specialty: string | null;
    provider_count: number;
    pm_system: string | null;
    group_npi: string | null;
    timezone: string | null;
    contact_consent: boolean;
    contact_consent_at: string | null;
    utm: Record<string, string> | null;
    is_client: boolean;
    plan: string;
  };
  owner: { name: string; email: string; phone: string } | null;
  baa: { version: string; signer: string; title: string; signed_at: string; ip: string | null }[];
  providers: { id: string; name: string; npi: string; specialty: string }[];
  files:
    | { id: string; name: string; type: string; status: string; rows: number; created_at: string }[]
    | null;
  runs: {
    id: string;
    tier: number;
    status: string;
    created_at: string;
    finished_at: string | null;
    headline_usd: number | null;
    reports: {
      id: string;
      version: number;
      published_at: string | null;
      unpublished_at: string | null;
      hold_reason: string | null;
      change_note: string | null;
    }[];
    engines: { engine: string; status: string; error: string | null; attempts: number }[];
  }[];
  assignments: { user_id: string; name: string; assignment: string }[];
  crm: { event: string; status: string; at: string; note: string | null }[];
  deletion_requests: {
    id: string;
    status: string;
    created_at: string;
    completed_at: string | null;
  }[];
  connection_requests: { option: string; pm_system: string; created_at: string }[];
  audit_log: { at: string; action: string; entity: string; actor: string | null }[] | null;
};
type Staff = { user_id: string; full_name: string; role: string };

export default function OrgDetail() {
  const { orgId } = useParams();
  const { ctx } = useAuth();
  const admin = ctx?.role === "admin";
  const d = useAsync(() => invoke<Detail>("organizations", { action: "detail", orgId }), [orgId]);
  const staff = useAsync(
    () => (admin ? rpc<Staff[]>("admin_list_users") : Promise.resolve([] as Staff[])),
    [admin],
  );
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [note, setNote] = useState<{
    kind: "republish" | "unpublish";
    runId: string;
    reportId?: string;
  } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [assign, setAssign] = useState({ user: "", as: "coder" });
  const [baaBusy, setBaaBusy] = useState(false);
  const [cancelRun, setCancelRun] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoCode, setDemoCode] = useState("");
  const [demoBusy, setDemoBusy] = useState(false);
  const [rerun, setRerun] = useState<{
    key: string;
    state: "busy" | "ok" | "error";
    text?: string;
  } | null>(null);
  const rerunEngine = async (runId: string, engine: string) => {
    const key = `${runId}:${engine}`;
    setRerun({ key, state: "busy" });
    try {
      await invoke("audit-action", { action: "rerun_engine", run_id: runId, engine });
      setRerun({ key, state: "ok", text: "Re-run started" });
      d.reload(true);
    } catch (e) {
      setRerun({ key, state: "error", text: errorText(e) });
    }
  };
  const downloadBaa = async () => {
    setBaaBusy(true);
    setMsg(null);
    try {
      if (!admin || !orgId) return;
      const { data, error } = await supabase
        .from("baa_agreements")
        .select("id,baa_version,signed_at")
        .eq("org_id", orgId)
        .eq("baa_version", BAA_VERSION);
      if (error) throw error;
      const agreement = currentBaa(data ?? []);
      if (!agreement) throw new Error("Current agreement unavailable");
      await downloadProtected(
        "baa-download",
        { org_id: orgId, agreement_id: agreement.id },
        "Signed-BAA.pdf",
      );
    } catch {
      setMsg({
        kind: "error",
        text: "Could not download the signed BAA. Please verify your identity and try again.",
      });
    } finally {
      setBaaBusy(false);
    }
  };

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null);
    try {
      await fn();
      setMsg({ kind: "success", text: ok });
      d.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  const download = async (fileId: string) => {
    try {
      await downloadProtected("get-download-url", { file_id: fileId }, "file");
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };

  return (
    <Loadable state={d}>
      {(x) => (
        <div>
          <PageHeader
            title={
              <>
                {x.org.name}
                <TestBadge show={x.org.is_test} />
              </>
            }
            subtitle={
              <>
                {LEAD_STATUS_LABEL[x.org.lead_status] ?? x.org.lead_status} · signed up{" "}
                {dateTime(x.org.created_at)}
              </>
            }
            actions={
              x.org.crm_lead_id && (
                <a
                  className="inline-flex items-center gap-1 text-sm"
                  href={`https://crm.zoho.com/crm/tab/Leads/${x.org.crm_lead_id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Zoho CRM <ExternalLink className="h-3 w-3" />
                </a>
              )
            }
          />
          {msg && (
            <div className="mb-4">
              <Alert kind={msg.kind}>{msg.text}</Alert>
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card title="Profile" className="lg:col-span-1">
              <dl className="space-y-1 text-sm">
                {[
                  [
                    "Owner",
                    x.owner ? `${x.owner.name} · ${x.owner.email} · ${x.owner.phone ?? ""}` : "-",
                  ],
                  ["Specialty", x.org.specialty],
                  ["Providers", x.org.provider_count],
                  ["PM system", x.org.pm_system],
                  ["Group NPI", x.org.group_npi],
                  ["Time zone", x.org.timezone],
                  [
                    "Contact consent",
                    x.org.contact_consent ? `Yes (${dateTime(x.org.contact_consent_at)})` : "No",
                  ],
                  [
                    "UTM",
                    Object.entries(x.org.utm ?? {})
                      .map(([k, v]) => `${k}=${v}`)
                      .join(" · ") || "-",
                  ],
                ].map(([k, v]) => (
                  <div key={k as string}>
                    <dt className="inline font-medium">{k}: </dt>
                    <dd className="inline text-slate-600">{String(v ?? "-")}</dd>
                  </div>
                ))}
              </dl>
              {admin && (
                <div className="mt-3">
                  <Checkbox
                    label="Client (keep data per service agreement)"
                    checked={!!x.org.is_client}
                    onChange={(e) =>
                      act(
                        () =>
                          rpc("admin_set_client", { p_org: orgId, p_is_client: e.target.checked }),
                        "Saved.",
                      )
                    }
                  />
                </div>
              )}
              {admin && (
                <div className="mt-2">
                  <Field label="Plan (identity check and audit log)">
                    <Select
                      value={planOf(x.org.plan)}
                      options={[
                        ["free", "Free Audit"],
                        ["essentials", "Essentials"],
                        ["complete", "Complete"],
                      ]}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (
                          window.confirm(
                            `Move this practice to ${PLAN_LABEL[v as Plan]}? Features above the plan lock; data is kept and reappears if they upgrade again.`,
                          )
                        )
                          act(async () => {
                            await ensureStepUp();
                            return rpc("admin_set_org_plan", { p_org: orgId, p_plan: v });
                          }, "Saved.");
                      }}
                    />
                  </Field>
                  <p className="mt-1 text-xs text-slate-600">
                    Free always includes: {FREE_FEATURES.join(", ")}. Plan prices, limits and
                    feature grid: Admin → Plans & limits.
                  </p>
                </div>
              )}
              {admin && (
                <div className="mt-2">
                  <Checkbox
                    label="Test organization (can upload while real uploads are Off; identity check and audit log)"
                    checked={!!x.org.is_test}
                    onChange={(e) => {
                      const v = e.target.checked;
                      if (
                        window.confirm(
                          v
                            ? "Mark this practice as Test? It will be able to upload while real uploads are Off."
                            : "Remove the Test mark? This practice will be blocked from uploading while real uploads are Off.",
                        )
                      )
                        act(
                          () => rpc("admin_set_org_test", { p_org: orgId, p_is_test: v }),
                          "Saved.",
                        );
                    }}
                  />
                </div>
              )}
              {admin && orgId && <UploadLimitsCard orgId={orgId} />}
              {admin && orgId && <RecoveryLimitsCard orgId={orgId} />}
              {orgId && canRemoveSummitDemo({ id: orgId, is_test: x.org.is_test }, ctx?.role) && (
                <Button
                  variant="danger"
                  className="mt-3"
                  onClick={() =>
                    act(async () => {
                      await ensureStepUp();
                      await rpc("admin_remove_summit_demo", { p_org: orgId });
                    }, "Demo data removed. Existing records retained.")
                  }
                >
                  Remove demo data
                </Button>
              )}
            </Card>
            <Card title="Assignments" className="lg:col-span-1">
              <ul className="space-y-1 text-sm">
                {x.assignments.map((a) => (
                  <li key={a.user_id + a.assignment} className="flex items-center justify-between">
                    {a.name}{" "}
                    <span className="flex items-center gap-2">
                      <Badge>{a.assignment}</Badge>
                      {admin && (
                        <Button
                          className="text-xs text-red-600"
                          onClick={() =>
                            act(
                              () =>
                                rpc("admin_assign", {
                                  p_org: orgId,
                                  p_user: a.user_id,
                                  p_assignment: a.assignment,
                                  p_add: false,
                                }),
                              "Removed.",
                            )
                          }
                        >
                          remove
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
                {x.assignments.length === 0 && (
                  <li className="text-slate-500">No coder or sales rep assigned.</li>
                )}
              </ul>
              {admin && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Select
                    className="max-w-[180px]"
                    value={assign.user}
                    onChange={(e) => setAssign({ ...assign, user: e.target.value })}
                    placeholder="Choose user"
                    options={(staff.data ?? []).map(
                      (s) => [s.user_id, `${s.full_name} (${s.role})`] as [string, string],
                    )}
                  />
                  <Select
                    className="max-w-[120px]"
                    value={assign.as}
                    onChange={(e) => setAssign({ ...assign, as: e.target.value })}
                    options={[
                      ["coder", "Coder"],
                      ["sales", "Sales"],
                    ]}
                  />
                  <Button
                    variant="secondary"
                    disabled={!assign.user}
                    hint="Choose a person to assign"
                    onClick={() =>
                      act(
                        () =>
                          rpc("admin_assign", {
                            p_org: orgId,
                            p_user: assign.user,
                            p_assignment: assign.as,
                            p_add: true,
                          }),
                        "Assigned.",
                      )
                    }
                  >
                    Assign
                  </Button>
                </div>
              )}
            </Card>
            <Card title="BAA" className="lg:col-span-1">
              {x.baa
                .filter((b) => b.version === BAA_VERSION)
                .map((b) => (
                  <p key={b.version} className="text-sm">
                    Signed version {b.version} by {b.signer}
                    {b.title ? `, ${b.title}` : ""} on{" "}
                    {formatBaaDateTime(b.signed_at, x.org.timezone)} from {b.ip ?? "unknown IP"}
                  </p>
                ))}
              {!x.baa.some((b) => b.version === BAA_VERSION) && (
                <p className="text-sm text-slate-500">
                  Current version {BAA_VERSION} not signed yet.
                </p>
              )}
              {x.baa.some((b) => b.version !== BAA_VERSION) && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold">
                    Previous agreements
                  </summary>
                  {x.baa
                    .filter((b) => b.version !== BAA_VERSION)
                    .map((b) => (
                      <p key={`${b.version}-${b.signed_at}`} className="mt-2 text-sm">
                        Version {b.version} signed by {b.signer} on{" "}
                        {formatBaaDateTime(b.signed_at, x.org.timezone)}. Historical acceptance only.
                      </p>
                    ))}
                </details>
              )}
              {admin && x.baa.some((b) => b.version === BAA_VERSION) && (
                <Button
                  className="mt-3"
                  variant="secondary"
                  loading={baaBusy}
                  onClick={downloadBaa}
                >
                  Download signed BAA (PDF)
                </Button>
              )}
            </Card>
          </div>
          {planOf(x.org.plan) === "complete" && orgId && (
            <div className="mt-4">
              <Card
                title="Monthly monitoring alerts"
                subtitle="Check these before publishing. The practice sees a month's alerts only after that month's report is published."
              >
                <AlertCentre orgId={orgId} compact />
              </Card>
            </div>
          )}

          <Card title="Audit runs" className="mt-6">
            <div className="space-y-4">
              {x.runs.map((r) => (
                <div key={r.id} className="rounded-md border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-medium">
                      Tier {r.tier} · {dateTime(r.created_at)} ·{" "}
                      <Badge
                        tone={
                          r.status === "complete" ? "green" : r.status === "failed" ? "red" : "blue"
                        }
                      >
                        {RUN_STATUS_LABEL[r.status]}
                      </Badge>
                      {partialLabel(r.status, r.engines) && (
                        <span className="ml-2 text-sm">{partialLabel(r.status, r.engines)}</span>
                      )}
                      {r.headline_usd ? (
                        <strong className="ml-2 text-emerald-700">{usd(r.headline_usd)}</strong>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/admin/audits/${r.id}/report`} className="text-sm">
                        View report
                      </Link>
                      {admin && (
                        <Button
                          variant="secondary"
                          className="!py-1"
                          onClick={() => {
                            setNote({ kind: "republish", runId: r.id });
                            setNoteText("");
                          }}
                        >
                          Republish
                        </Button>
                      )}
                      {admin && canCancelTier2(r) && (
                        <Button
                          variant="danger"
                          className="!py-1"
                          onClick={() => {
                            setCancelRun(r.id);
                            setCancelReason("");
                          }}
                        >
                          Cancel request
                        </Button>
                      )}
                    </div>
                  </div>
                  {r.reports.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {r.reports.map((rp) => (
                        <span
                          key={rp.id}
                          className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1"
                        >
                          v{rp.version}:
                          {rp.unpublished_at
                            ? " unpublished"
                            : rp.published_at
                              ? " published"
                              : rp.version < Math.max(...r.reports.map((v) => v.version))
                                ? " superseded (was held, never shown to the practice)"
                                : ` held (${rp.hold_reason})`}
                          {rp.change_note ? ` - ${rp.change_note}` : ""}
                          {admin && rp.published_at && !rp.unpublished_at && (
                            <Button
                              className="text-red-600"
                              onClick={() => {
                                setNote({ kind: "unpublish", runId: r.id, reportId: rp.id });
                                setNoteText("");
                              }}
                            >
                              unpublish
                            </Button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                  {r.engines.length > 0 && (
                    <div className="mt-3 grid gap-1 text-xs sm:grid-cols-2 lg:grid-cols-3">
                      {r.engines.map((e) => (
                        <div
                          key={e.engine}
                          className="flex items-center justify-between rounded bg-slate-50 px-2 py-1"
                        >
                          <span>
                            {ENGINE_LABEL[e.engine] ?? e.engine}:{" "}
                            <span className={e.status === "failed" ? "text-red-700" : ""}>
                              {e.status}
                              {e.status === "failed" && e.attempts
                                ? ` after ${e.attempts} ${e.attempts === 1 ? "try" : "tries"}`
                                : ""}
                              {e.status === "failed" && e.error ? ` — ${e.error}` : ""}
                            </span>
                          </span>
                          {admin &&
                            (() => {
                              const k = `${r.id}:${e.engine}`;
                              const st = rerun?.key === k ? rerun : null;
                              return (
                                <span className="flex items-center gap-2">
                                  {st?.text && (
                                    <span
                                      role="status"
                                      className={
                                        st.state === "error" ? "text-red-700" : "text-ink-muted"
                                      }
                                    >
                                      {st.text}
                                    </span>
                                  )}
                                  <Button
                                    className="text-brand-700"
                                    title={e.error ?? ""}
                                    disabled={st?.state === "busy"}
                                    onClick={() => rerunEngine(r.id, e.engine)}
                                  >
                                    {st?.state === "busy" ? "Starting…" : "Re-run this engine"}
                                  </Button>
                                </span>
                              );
                            })()}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {x.runs.length === 0 && <p className="text-sm text-slate-500">No audits yet.</p>}
            </div>
          </Card>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {x.files && (
              <Card title="Files">
                <Table
                  rows={x.files}
                  rowKey={(f) => f.id}
                  columns={[
                    { key: "name", header: "File" },
                    {
                      key: "type",
                      header: "Type",
                      render: (f) => REPORT_TYPE_LABEL[f.type] ?? f.type,
                    },
                    { key: "status", header: "Status" },
                    { key: "rows", header: "Rows" },
                    {
                      key: "dl",
                      header: "",
                      render: (f) => (
                        <Button className="text-sm text-brand-700" onClick={() => download(f.id)}>
                          Download
                        </Button>
                      ),
                    },
                  ]}
                />
              </Card>
            )}
            <Card title="CRM sync">
              <Table
                rows={x.crm}
                rowKey={(c, i) => c.at + i}
                columns={[
                  { key: "event", header: "Event" },
                  { key: "status", header: "Status" },
                  { key: "at", header: "When", render: (c) => dateTime(c.at) },
                  { key: "note", header: "Note" },
                ]}
              />
            </Card>
            <Card title="Deletion requests">
              {x.deletion_requests.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-1 text-sm"
                >
                  <span>
                    {dateTime(r.created_at)} ·{" "}
                    <Badge tone={r.status === "completed" ? "green" : "amber"}>{r.status}</Badge>
                  </span>
                  {admin && r.status === "pending" && (
                    <span className="flex gap-2">
                      <Button
                        className="!py-1"
                        onClick={() =>
                          act(
                            () =>
                              rpc("admin_decide_deletion", { p_request: r.id, p_approve: true }, { authenticatorOnly: true }),
                            "Approved. Processing starts only while retention is switched on.",
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        variant="secondary"
                        className="!py-1"
                        onClick={() =>
                          act(
                            () =>
                              rpc("admin_decide_deletion", { p_request: r.id, p_approve: false }, { authenticatorOnly: true }),
                            "Rejected.",
                          )
                        }
                      >
                        Reject
                      </Button>
                    </span>
                  )}
                  {admin && r.status === "approved" && (
                    <Button
                      variant="danger"
                      className="!py-1"
                      onClick={() =>
                        act(async () => {
                          await ensureStepUp({ authenticatorOnly: true });
                          const result = await invoke<{ completed: number; held: number; pending: number }>("daily-jobs", { action: "process_deletions", request_id: r.id });
                          if (result.held) throw new Error("Deletion is held. Check the retention switch and safety holds.");
                          if (result.pending) throw new Error("Data removed; storage cleanup is pending and will retry next hour.");
                          if (!result.completed) throw new Error("No deletion completed. Refresh the request status.");
                        }, "Deletion completed.")
                      }
                    >
                      Run deletion now
                    </Button>
                  )}
                </div>
              ))}
              {x.deletion_requests.length === 0 && <p className="text-sm text-slate-500">None.</p>}
              {x.connection_requests.length > 0 && (
                <div className="mt-4 text-sm">
                  <div className="font-medium">"Connect my system" requests</div>
                  {x.connection_requests.map((c, i) => (
                    <div key={i} className="text-slate-600">
                      {c.option} · {c.pm_system} · {dateTime(c.created_at)}
                    </div>
                  ))}
                </div>
              )}
            </Card>
            {x.audit_log && (
              <Card title="Audit log (latest 100)">
                <div className="max-h-80 overflow-y-auto">
                  <Table
                    rows={x.audit_log}
                    rowKey={(l, i) => l.at + i}
                    columns={[
                      { key: "at", header: "When", render: (l) => dateTime(l.at) },
                      { key: "actor", header: "Who", render: (l) => l.actor ?? "system" },
                      { key: "action", header: "Action" },
                    ]}
                  />
                </div>
              </Card>
            )}
          </div>

          <Modal
            open={demoOpen}
            onClose={() => {
              if (!demoBusy) setDemoOpen(false);
            }}
            title="Finish demo setup"
            footer={
              <>
                <Button variant="secondary" disabled={demoBusy} onClick={() => setDemoOpen(false)}>
                  Cancel
                </Button>
                <Button
                  loading={demoBusy}
                  disabled={!/^\d{6}$/.test(demoCode)}
                  hint="Enter your 6-digit code"
                  onClick={async () => {
                    setDemoBusy(true);
                    setMsg(null);
                    try {
                      await securityRequest("step-up", { code: demoCode });
                      await invoke("summit-demo", { org_id: orgId, check_only: true });
                      await invoke("summit-demo", { org_id: orgId });
                      setDemoOpen(false);
                      setMsg({
                        kind: "success",
                        text: "Demo setup finished: 12 monthly reports published and recovery payments matched. No emails or Zoho tasks.",
                      });
                      d.reload(true);
                    } catch (e) {
                      setMsg({ kind: "error", text: errorText(e) });
                    } finally {
                      setDemoBusy(false);
                      setDemoCode("");
                    }
                  }}
                >
                  Finish demo setup
                </Button>
              </>
            }
          >
            <label className="block text-sm" htmlFor="demo-authenticator">
              6-digit authenticator code
            </label>
            <Input
              id="demo-authenticator"
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              value={demoCode}
              onChange={(e) => setDemoCode(e.target.value)}
            />
          </Modal>
          <Modal
            open={!!cancelRun}
            onClose={() => {
              if (!cancelBusy) setCancelRun(null);
            }}
            title="Cancel chart-review request"
            footer={
              <>
                <Button
                  variant="secondary"
                  disabled={cancelBusy}
                  onClick={() => setCancelRun(null)}
                >
                  Keep request
                </Button>
                <Button
                  variant="danger"
                  loading={cancelBusy}
                  disabled={!cancelReason.trim()}
                  hint="Enter a reason to cancel"
                  onClick={async () => {
                    setCancelBusy(true);
                    await act(
                      () =>
                        rpc("admin_cancel_tier2_request", {
                          p_run: cancelRun,
                          p_reason: cancelReason.trim(),
                        }),
                      "Chart-review request cancelled. Nothing was deleted.",
                    );
                    setCancelBusy(false);
                    setCancelRun(null);
                  }}
                >
                  Cancel request
                </Button>
              </>
            }
          >
            <p className="mb-2 text-sm">
              The request will show as Cancelled and stop waiting for chart notes. Nothing is
              deleted. You will be asked for your authenticator code.
            </p>
            <Textarea
              rows={2}
              aria-label="Reason for cancelling"
              placeholder="Reason (required, saved with the request)"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </Modal>
          <Modal
            open={!!note}
            onClose={() => setNote(null)}
            title={note?.kind === "republish" ? "Republish report" : "Unpublish report"}
            footer={
              <>
                <Button variant="secondary" onClick={() => setNote(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={!noteText.trim()}
                  hint="Write a note first"
                  onClick={async () => {
                    const n = note;
                    if (!n) return;
                    setNote(null);
                    await act(
                      () =>
                        n.kind === "republish"
                          ? invoke("audit-action", {
                              action: "republish",
                              run_id: n.runId,
                              change_note: noteText,
                            })
                          : rpc("admin_unpublish_report", {
                              p_report: n.reportId,
                              p_note: noteText,
                            }),
                      n.kind === "republish"
                        ? "New report version published."
                        : "Report unpublished.",
                    );
                  }}
                >
                  Confirm
                </Button>
              </>
            }
          >
            <p className="mb-2 text-sm text-slate-600">
              {note?.kind === "republish"
                ? "A new version is built from the current findings; the previous version is kept."
                : "The client will no longer see this version."}
            </p>
            <Textarea
              rows={3}
              aria-label="Change note"
              required
              placeholder="Change note (required)"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
          </Modal>
        </div>
      )}
    </Loadable>
  );
}
