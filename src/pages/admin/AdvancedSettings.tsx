import { EmailPreview } from "@/components/admin/EmailPreview";
import { ensureStepUp } from "@/lib/security-client";
import { useState } from "react";
import { Building2, Mail, ShieldCheck, Database, ToggleLeft, Plug, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { validateUploadOpening } from "@/lib/admin-change-policy";
import { useAsync } from "@/lib/hooks";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Card,
  Field,
  Input,
  Loadable,
  Modal,
  PageHeader,
} from "@/components/ui";
import EngineSettings from "./EngineSettings";
import { StagingDataCard } from "@/components/admin/StagingDataCard";
import { PhiKeyCard } from "@/components/admin/PhiKeyCard";
import { BookingSettingsCard } from "@/components/admin/BookingSettingsCard";
import { LinkButton } from "@/components/ui";

function StaffMfaNotice() {
  return (
    <Card title="Two-step sign-in for staff accounts">
      <p className="text-sm">
        Always on — admin, coder and sales must enter an authenticator code to sign in. This can't
        be turned off.
      </p>
    </Card>
  );
}
function AcceptUploadsSetting() {
  const state = useAsync(async () => {
    const { data, error } = await supabase
      .from("engine_settings")
      .select("value")
      .eq("key", "uploads.accept_real")
      .maybeSingle();
    if (error) throw new Error("Setting unavailable.");
    return data?.value === true;
  }, []);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [baasSigned, setBaasSigned] = useState(false);
  const [legalApproved, setLegalApproved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const on = state.data === true;
  const save = async () => {
    const invalid = validateUploadOpening({ enabled: !on, reason, baasSigned, legalApproved });
    if (invalid) {
      setSaveError(invalid);
      return;
    }
    setBusy(true);
    setConfirm(false);
    try {
      const verifiedAfter = new Date().toISOString();
      await ensureStepUp({ authenticatorOnly: true });
      const { error } = await supabase.rpc("admin_set_setting_reviewed", {
        p_key: "uploads.accept_real",
        p_value: !on,
        p_reason: reason.trim() || "Emergency closure of real uploads",
        p_baas_signed: baasSigned,
        p_legal_approved: legalApproved,
        p_verified_after: verifiedAfter,
      });
      if (error?.code === "PGRST202" && on) {
        // Keep emergency closure available while the reviewed SQL is awaiting approval.
        const closed = await supabase.rpc("admin_set_setting", {
          p_key: "uploads.accept_real",
          p_value: false,
        });
        if (closed.error) throw new Error("Could not close real uploads. Please try again.");
      } else if (error)
        throw new Error(
          "Reviewed upload safeguard is not available yet. Real uploads were not enabled.",
        );
      state.reload(true);
      toast.success(on ? "Real uploads are now closed." : "Real uploads are now open.");
    } catch (e) {
      toast.error(
        e instanceof Error && e.message !== "Verification cancelled."
          ? e.message
          : "Identity check was cancelled. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Accept real uploads">
      <Loadable state={state}>
        {() => (
          <div className="settings-row">
            <span className="text-sm">
              {on ? "On" : "Off"} — practices{" "}
              {on ? "can upload billing files" : "see “Uploads open soon” and cannot upload files"}.
            </span>
            <Button
              variant={on ? "secondary" : "primary"}
              onClick={() => {
                setReason("");
                setBaasSigned(false);
                setLegalApproved(false);
                setSaveError(null);
                setConfirm(true);
              }}
            >
              {on ? "Turn off" : "Turn on"}
            </Button>
          </div>
        )}
      </Loadable>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={on ? "Stop accepting real uploads?" : "Start accepting real uploads?"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={save}>
              Verify & save
            </Button>
          </>
        }
      >
        <Alert kind="warning">
          {on
            ? "Practices will no longer be able to upload files."
            : "Practices with a signed BAA will be able to upload real billing data."}
        </Alert>
        <p className="mt-3 text-sm">This change is recorded in the audit log.</p>
        <Field label="Reason" hint="No patient information or secrets.">
          <Input maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {!on && (
          <div className="mt-3 space-y-3">
            <Checkbox
              label="BAAs signed"
              checked={baasSigned}
              onChange={(e) => setBaasSigned(e.target.checked)}
            />
            <Checkbox
              label="Legal approved"
              checked={legalApproved}
              onChange={(e) => setLegalApproved(e.target.checked)}
            />
          </div>
        )}
        {saveError && <Alert kind="error">{saveError}</Alert>}
      </Modal>
    </Card>
  );
}
const sections = [
  ["branding", "Branding", Building2],
  ["email", "Email provider", Mail],
  ["preview", "Email preview", Mail],
  ["security", "Security policies", ShieldCheck],
  ["booking", "Booking", CalendarDays],
  ["retention", "Data retention", Database],
  ["features", "Feature flags", ToggleLeft],
  ["integrations", "Integrations", Plug],
  ["engine", "Audit engine", Database],
] as const;

export default function AdvancedAdminSettings() {
  const [tab, setTab] = useState("security");
  return (
    <div>
      <PageHeader title="Admin settings" />
      <div className="settings-layout">
        <nav aria-label="Admin settings sections" className="settings-nav">
          {sections.map(([id, label, Icon]) => (
            <Button
              key={id}
              variant="ghost"
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Button>
          ))}
        </nav>
        <div className="settings-content">
          {tab === "booking" && <BookingSettingsCard />}
          {tab === "branding" && (
            <Card title="Email branding">
              <UnavailableRows rows={["From name", "From email"]} />
              <p className="settings-unavailable">
                Sender settings are managed securely outside this page. Editing them here is not
                connected.
              </p>
            </Card>
          )}
          {tab === "email" && (
            <Card title="Transactional email">
              <UnavailableRows rows={["Resend", "Postmark"]} />
              <p className="settings-unavailable">
                The configured provider cannot be verified from this page. Provider switching is not
                connected here.
              </p>
            </Card>
          )}
          {tab === "preview" && <EmailPreview />}
          {tab === "security" && <AcceptUploadsSetting />}
          {tab === "security" && (
            <>
              <StaffMfaNotice />
              <PhiKeyCard />
            </>
          )}
          {tab === "security" && (
            <Card title="Security policies">
              <dl>
                {[
                  ["Password length", "At least 12 characters"],
                  ["Absolute session maximum", "12 hours"],
                  ["Idle timeout", "15 minutes internal · 60 minutes practice"],
                  [
                    "Failed sign-ins",
                    "Challenge after 5 in 15 minutes · Lock after 10 for 30 minutes",
                  ],
                  ["Sensitive action verification", "Within 5 minutes"],
                ].map(([label, value]) => (
                  <div className="settings-row" key={label}>
                    <dt>{label}</dt>
                    <dd className="text-sm">{value}</dd>
                  </div>
                ))}
              </dl>
              <Alert>
                These are application policy requirements, not verified hosted settings. Policy
                editing and rate-limit configuration are not connected.
              </Alert>
            </Card>
          )}
          {tab === "retention" && <AdminRetention />}
          {tab === "features" && (
            <LinkButton to="/admin/product" variant="secondary">
              Manage product feature flags
            </LinkButton>
          )}
          {tab === "integrations" && (
            <Card title="Integration status">
              <ZohoStatusRow />
              <KeyStatusRows />
              <UnavailableRows rows={["Resend"]} />
              <p className="settings-unavailable">
                Turnstile and SAM.gov are checked on the server. No credentials or key values are
                displayed.
              </p>
            </Card>
          )}
          {tab === "engine" && <EngineSettings />}
          {tab === "features" && <StagingDataCard />}
        </div>
      </div>
    </div>
  );
}
function ZohoStatusRow() {
  const state = useAsync(async () => {
    const r = await fetch("/api/public/health", { cache: "no-store" });
    const j = (await r.json().catch(() => null)) as { checks?: { crm?: string } } | null;
    return j?.checks?.crm ?? "unknown";
  }, []);
  const label: Record<string, string> = {
    ok: "Connected",
    down: "Connection error",
    not_configured: "Not connected",
    unknown: "Status unavailable",
  };
  return (
    <div className="settings-row">
      <strong>Zoho CRM</strong>
      {state.loading ? (
        <Badge>Checking…</Badge>
      ) : (
        <Badge>{label[state.data ?? "unknown"] ?? "Status unavailable"}</Badge>
      )}
    </div>
  );
}
function KeyStatusRows() {
  const state = useAsync(async () => {
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/public/admin-control", {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "integrations" }),
    });
    if (!r.ok) throw new Error("unavailable");
    return (await r.json()) as {
      turnstile: { secret: string; site_key: string; preview_test_keys: boolean };
      sam: {
        key: string;
        status: string;
        error: string | null;
        version: string | null;
        loaded_at: string | null;
        fresh: boolean;
      };
    };
  }, []);
  if (state.loading)
    return (
      <>
        <div className="settings-row">
          <strong>Turnstile</strong>
          <Badge>Checking…</Badge>
        </div>
        <div className="settings-row">
          <strong>SAM.gov</strong>
          <Badge>Checking…</Badge>
        </div>
      </>
    );
  const d = state.data;
  if (!d) return <UnavailableRows rows={["Turnstile", "SAM.gov"]} />;
  const t =
    d.turnstile.secret === "verified" && d.turnstile.site_key === "set"
      ? "Verified"
      : d.turnstile.secret === "rejected"
        ? "Secret key rejected"
        : d.turnstile.secret === "not_configured"
          ? "Secret key not set"
          : d.turnstile.secret === "verified"
            ? "Secret verified · site key not set"
            : "Status unavailable";
  const s =
    d.sam.key === "missing"
      ? "Key not set"
      : d.sam.error === "SAM_KEY_REJECTED"
        ? "Key rejected — renew"
        : d.sam.status === "ok" && d.sam.fresh
          ? "Verified"
          : d.sam.status === "running"
            ? "Loading list…"
            : d.sam.status === "never"
              ? "Waiting for first load"
              : "Reload failed";
  return (
    <>
      <div className="settings-row">
        <strong>Turnstile</strong>
        <Badge>{t}</Badge>
      </div>
      <div className="settings-row">
        <strong>SAM.gov</strong>
        <Badge>{s}</Badge>
        {d.sam.version && <span className="text-xs text-ink-muted">{d.sam.version}</span>}
      </div>
    </>
  );
}
function UnavailableRows({ rows }: { rows: string[] }) {
  return (
    <div>
      {rows.map((label) => (
        <div key={label} className="settings-row">
          <strong>{label}</strong>
          <Badge>Not verified</Badge>
        </div>
      ))}
    </div>
  );
}
function AdminRetention() {
  const state = useAsync(async () => {
    const { data, error } = await supabase
      .from("engine_settings")
      .select("value")
      .eq("key", "retention.prospect_days")
      .maybeSingle();
    if (error || (data && typeof data.value !== "number"))
      throw new Error("Configured retention period unavailable.");
    return data?.value ?? "";
  }, []);
  const lifecycle = useAsync(() => rpc<{ enabled: boolean; due: { name: string; last_report: string | null; last_upload: string | null; detail_hold: boolean }[]; pending: number }>("admin_retention_status"), []);
  const [switchConfirm, setSwitchConfirm] = useState(false);
  const [switchReason, setSwitchReason] = useState("");
  const saveSwitch = async () => {
    if (!switchReason.trim()) { setError("Enter a reason for this change."); return; }
    setBusy(true); setSwitchConfirm(false); setError(null);
    try {
      await rpc("admin_set_setting", { p_key: "retention.purge_enabled", p_value: lifecycle.data?.enabled !== true }, { authenticatorOnly: true });
      await lifecycle.reload(true);
      toast.success("Retention switch saved.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save the retention switch."); }
    finally { setBusy(false); }
  };
  const [days, setDays] = useState<string | null>(null);
  const [retentionReason, setRetentionReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    const value = Number(days ?? state.data);
    if (!retentionReason.trim()) {
      setError("Enter a reason for this change.");
      return;
    }
    if (!Number.isInteger(value) || value < 1 || value > 3650) {
      setError("Enter 1–3650 whole days.");
      return;
    }
    setBusy(true);
    setError(null);
    setConfirm(false);
    try {
      await rpc(
        "admin_set_setting",
        { p_key: "retention.prospect_days", p_value: value },
        { authenticatorOnly: true },
      );
      state.reload(true);
      toast.success("Retention period saved.");
    } catch (e) {
      const code = e && typeof e === "object" && "code" in e ? String(e.code) : "";
      setError(
        e instanceof Error
          ? `${e.message}${code ? ` (${code})` : ""}`
          : "Could not save the retention period. Please try again.",
      );
      setConfirm(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Data retention">
      <Loadable state={state}>
        {(value) => (
          <div className="space-y-4">
            <Field label="Days after report release">
              <Input
                type="number"
                min={1}
                max={3650}
                value={days ?? String(value)}
                onChange={(e) => setDays(e.target.value)}
              />
            </Field>
            <p className="text-sm text-ink-muted">
              Raw uploads and chart notes are purged after release; de-identified totals are
              retained.
            </p>
            <Button
              onClick={() => {
                setError(null);
                setConfirm(true);
              }}
            >
              Review change
            </Button>
          </div>
        )}
      </Loadable>
      <Loadable state={lifecycle}>
        {(value) => <div className="mt-4 space-y-3">
          <p>Automatic purge and approved deletion requests: <strong>{value.enabled ? "On" : "Off"}</strong> · {value.pending} storage cleanups pending</p>
          <Button variant={value.enabled ? "secondary" : "danger"} disabled={busy} onClick={() => { setError(null); setSwitchReason(""); setSwitchConfirm(true); }}>
            {value.enabled ? "Turn retention off" : "Review turning retention on"}
          </Button>
          <h3 className="font-semibold">Practices due</h3>
          {value.due.length === 0 ? <p>No prospects are due.</p> : value.due.map((o, i) => <p key={i}>
            {o.name} · Report: {o.last_report?.slice(0, 10) ?? "Not delivered"} · Last upload: {o.last_upload?.slice(0, 10) ?? "None"}
            {o.detail_hold && " · Held: saved report contains claim-level details"}
          </p>)}
        </div>}
      </Loadable>
      {lifecycle.error && <p className="text-sm">Retention stays off if migration 0194 has not been installed.</p>}
      <Modal open={switchConfirm} onClose={() => setSwitchConfirm(false)} title="Confirm retention switch" footer={<>
        <Button variant="secondary" onClick={() => setSwitchConfirm(false)}>Cancel</Button>
        <Button loading={busy} onClick={saveSwitch}>Verify & save switch</Button>
      </>}>
        <p>{lifecycle.data?.enabled ? "Stop deletion processing, including pending storage cleanup?" : "Enable permanent deletion for due prospects and admin-approved requests? Saved report details and active work remain held. Review the due list first."}</p>
        <Field label="Reason" hint="No patient information or secrets."><Input value={switchReason} maxLength={500} onChange={e => setSwitchReason(e.target.value)} /></Field>
      </Modal>
      {error && !confirm && <Alert kind="error">{error}</Alert>}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Confirm retention change"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={save}>
              Verify & save
            </Button>
          </>
        }
      >
        <p>
          Change retention to {days ?? state.data} days after report release? This affects automatic
          deletion and is recorded in the audit log.
        </p>
        <Field label="Reason" hint="No patient information or secrets.">
          <Input
            maxLength={500}
            value={retentionReason}
            onChange={(e) => setRetentionReason(e.target.value)}
          />
        </Field>
        {error && <Alert kind="error">{error}</Alert>}
      </Modal>
    </Card>
  );
}
