import { useState } from "react";
import { useSearchParams } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { errorText, invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { configuredRetentionDays, RETENTION_DAYS } from "@/lib/retention";
import { useAuth, PRACTICE_MFA_SETUP_ENABLED } from "@/lib/auth";
import { LEAD_STATUS_LABEL, dateTime, isValidEmail } from "@/lib/format";
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Loadable,
  PageHeader,
  Select,
  Table,
  Tabs,
} from "@/components/ui";
import { PracticeProfileForm } from "@/components/practice/PracticeProfileForm";
import { LocationsEditor } from "@/components/practice/LocationsEditor";
import { ProvidersEditor } from "@/components/practice/ProvidersEditor";
import { PayersEditor } from "@/components/practice/PayersEditor";
import { StaffEditor } from "@/components/practice/StaffEditor";
import { MyProfileCard } from "@/components/practice/MyProfileCard";
import { TwoStepCard } from "@/components/practice/TwoStepCard";
import { ActiveSessions } from "@/components/security/ActiveSessions";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";
import { TwoFactorCard } from "@/components/settings/TwoFactorCard";
import { PasswordSettings } from "@/components/settings/PasswordSettings";
import { useTheme } from "@/lib/theme";
import { Checkbox, LinkButton } from "@/components/ui";
import {
  UserRound,
  ShieldCheck,
  Bell,
  Palette,
  Building2,
  Users,
  Database,
  LifeBuoy,
  Plug,
} from "lucide-react";
import { ConnectionsSettings } from "@/components/connections/ConnectionsSettings";
import { UnlockMore } from "@/components/practice/UnlockMore";
import { hasPaidAccess } from "@/lib/plans";
import { SUPPORT_EMAIL } from "@/lib/constants";
import Baa from "./Baa";

type Tab =
  | "profile"
  | "practice"
  | "team"
  | "providers"
  | "locations"
  | "payers"
  | "staff"
  | "sync"
  | "connections"
  | "security"
  | "privacy"
  | "appearance"
  | "notifications"
  | "help";
const MENU = [
  ["profile", "Profile", UserRound],
  ["security", "Security", ShieldCheck],
  ["notifications", "Notifications", Bell],
  ["appearance", "Appearance", Palette],
  ["practice", "Practice", Building2],
  ["team", "Team & roles", Users],
  ["connections", "Connections", Plug],
  ["privacy", "Data & privacy", Database],
  ["help", "Help", LifeBuoy],
] as const;

export default function Settings() {
  const [q, setQ] = useSearchParams();
  const tab = (q.get("tab") as Tab) ?? "profile";
  const { ctx } = useAuth();
  return (
    <div>
      <PageHeader title="Advanced settings" />
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {MENU.map(([id, label, Icon]) => (
            <Button
              key={id}
              variant="ghost"
              aria-current={
                tab === id ||
                (id === "practice" && ["providers", "locations", "payers", "staff"].includes(tab))
                  ? "page"
                  : undefined
              }
              onClick={() => setQ({ tab: id })}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Button>
          ))}
        </nav>
        <div className="settings-content">
          {tab === "profile" && <MyProfileCard />}
          {tab === "practice" && (
            <>
              <Tabs
                active="practice"
                onChange={(t) => setQ({ tab: t })}
                tabs={[
                  ["practice", "Profile"],
                  ["locations", "Locations"],
                  ["providers", "Providers"],
                  ["payers", "Payers"],
                  ["staff", "Staff roster"],
                ]}
              />
              <Card title="Practice profile">
                <PracticeProfileForm />
              </Card>
            </>
          )}
          {tab === "team" && <Team />}
          {["providers", "locations", "payers", "staff"].includes(tab) && (
            <Tabs
              active={tab}
              onChange={(t) => setQ({ tab: t })}
              tabs={[
                ["practice", "Profile"],
                ["locations", "Locations"],
                ["providers", "Providers"],
                ["payers", "Payers"],
                ["staff", "Staff roster"],
              ]}
            />
          )}
          {tab === "providers" && (
            <Card title="Providers">
              <ProvidersEditor />
            </Card>
          )}
          {tab === "locations" && (
            <Card title="Locations">
              <LocationsEditor />
            </Card>
          )}
          {tab === "payers" && (
            <Card title="Payers">
              <PayersEditor />
            </Card>
          )}
          {tab === "staff" && (
            <Card title="Staff roster">
              <StaffEditor />
            </Card>
          )}
          {tab === "sync" && <Sync />}
          {tab === "connections" && (hasPaidAccess(ctx) ? <ConnectionsSettings /> : <UnlockMore />)}
          {tab === "security" && (
            <>
              {PRACTICE_MFA_SETUP_ENABLED && (
                <>
                  <Alert kind="info">
                    We recommend enabling an authenticator to protect your practice account.
                  </Alert>
                </>
              )}
              <PasswordSettings />
              <TwoFactorCard />
              {PRACTICE_MFA_SETUP_ENABLED && <TwoStepCard />}
              <ActiveSessions />
              <Card title="Recent login history">
                <p className="settings-unavailable">
                  Login history and approximate locations are not available. Active sessions above
                  show device and sign-in time; no IP addresses are displayed.
                </p>
              </Card>
            </>
          )}
          {tab === "privacy" && <Privacy />}
          {tab === "appearance" && <AppearanceSettings />}
          {tab === "notifications" && <Notifications />}
          {tab === "help" && <Help />}
        </div>
      </div>
    </div>
  );
}

type Member = {
  user_id: string | null;
  full_name: string | null;
  email: string;
  role: string;
  created_at: string | null;
  pending: boolean;
  invitation_id: string | null;
};
function Team() {
  const { ctx } = useAuth();
  const owner = ctx?.role === "practice_owner";
  const team = useAsync(async () => {
    const [rows, inactive, seats] = await Promise.all([
      rpc<Member[]>("list_team"),
      rpc<string[]>("list_team_inactive"),
      ctx?.org_id
        ? rpc<{ limit: number | null; active: number; exempt: boolean } | null>("org_seat_status", {
            p_org: ctx.org_id,
          })
        : null,
    ]);
    const off = new Set(inactive ?? []);
    return Object.assign(
      rows.map((r) => ({ ...r, inactive: !!r.user_id && off.has(r.user_id) })),
      { seats },
    );
  }, [ctx?.org_id]);
  const setActive = async (m: Member, active: boolean) => {
    if (
      !active &&
      !confirm(
        `Make ${m.email} inactive? They can't sign in until made active again; their data and history are kept.`,
      )
    )
      return;
    setMsg(null);
    try {
      await invoke("manage-users", { action: "set_member_active", user_id: m.user_id, active });
      team.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  const [email, setEmail] = useState("");
  const inviteEmailValid = isValidEmail(email);
  const [role, setRole] = useState("practice_member");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string; link?: string } | null>(
    null,
  );
  const invite = async () => {
    if (!isValidEmail(email)) return;
    const target = email.trim();
    setMsg(null);
    try {
      const r = await invoke<{ link: string }>("manage-users", {
        action: "invite_member",
        email: target,
        role,
      });
      setMsg({
        kind: "success",
        text: `Invitation sent to ${target}. You can also share this link:`,
        link: r.link,
      });
      setEmail("");
      team.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  const remove = async (m: Member) => {
    if (!confirm(`Remove ${m.email}?`)) return;
    try {
      await rpc("remove_team_member", { p_user: m.user_id, p_invitation: m.invitation_id });
      team.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  return (
    <Card
      title="Team members"
      subtitle="Members can upload files and view reports; only owners sign the BAA, invite users or request deletion"
    >
      <Loadable state={team}>
        {(rows) => {
          const s = rows.seats;
          const active = rows.filter((r) => !r.pending && !r.inactive).length;
          return (
            <>
              {s && !s.exempt && s.limit !== null && (
                <p
                  className={`mb-3 text-sm ${active > s.limit ? "font-medium text-red-700" : "text-slate-600"}`}
                >
                  {active > s.limit
                    ? `Your plan includes ${s.limit} active user${s.limit === 1 ? "" : "s"}, and ${active} are active. Please choose who stays active: make the others inactive (nobody is deleted).`
                    : `${active} of ${s.limit} active user${s.limit === 1 ? "" : "s"} on your plan.`}
                </p>
              )}
              <Table
                rows={rows}
                rowKey={(r) => r.email}
                columns={[
                  { key: "name", header: "Name", render: (r) => r.full_name ?? "-" },
                  { key: "email", header: "Email" },
                  {
                    key: "role",
                    header: "Role",
                    render: (r) => <>{r.role === "practice_owner" ? "Owner" : "Member"}</>,
                  },
                  {
                    key: "status",
                    header: "",
                    render: (r) =>
                      r.pending ? (
                        <Badge tone="amber">Invited</Badge>
                      ) : r.inactive ? (
                        <Badge tone="gray">Inactive</Badge>
                      ) : (
                        <Badge tone="green">Active</Badge>
                      ),
                  },
                  ...(owner
                    ? [
                        {
                          key: "x",
                          header: "",
                          render: (r: Member & { inactive?: boolean }) =>
                            r.user_id === ctx?.user_id ? null : (
                              <span className="inline-flex gap-1">
                                {!r.pending && (
                                  <Button
                                    variant="ghost"
                                    className="!px-2 !py-1"
                                    onClick={() => setActive(r, !!r.inactive)}
                                  >
                                    {r.inactive ? "Make active" : "Make inactive"}
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  className="!px-2 !py-1 text-red-600"
                                  onClick={() => remove(r)}
                                >
                                  {r.pending ? "Cancel invite" : "Remove"}
                                </Button>
                              </span>
                            ),
                        },
                      ]
                    : []),
                ]}
              />
            </>
          );
        }}
      </Loadable>
      {owner && (
        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <Field label="Invite by email">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
          </div>
          <Field label="Role">
            <Select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              options={[
                ["practice_member", "Member"],
                ["practice_owner", "Owner"],
              ]}
            />
          </Field>
          <div className="self-end">
            <Button
              onClick={invite}
              disabled={!inviteEmailValid}
              hint="Enter a valid email to invite"
            >
              Send invitation
            </Button>
          </div>
        </div>
      )}
      {msg && (
        <div className="mt-3">
          <Alert kind={msg.kind}>
            {msg.text}
            {msg.link && <div className="mt-1 break-all font-mono text-xs">{msg.link}</div>}
          </Alert>
        </div>
      )}
      {owner && (
        <p className="mt-4 settings-unavailable">
          Changing an existing member’s role is not connected. Contact support for an access change.
        </p>
      )}
    </Card>
  );
}

type SyncRow = {
  id: number;
  event: string;
  status: string;
  at: string;
  attempts: number;
  note: string | null;
};
function Sync() {
  const { ctx } = useAuth();
  const rows = useAsync(async () => {
    const { data, error } = await supabase
      .from("crm_sync_log")
      .select("id,event,status,at,attempts,note")
      .eq("org_id", ctx!.org_id)
      .order("id", { ascending: false });
    if (error) throw error;
    return data as SyncRow[];
  }, [ctx?.org_id]);
  const [busy, setBusy] = useState(false);
  const sync = async () => {
    setBusy(true);
    await invoke("crm-sync", {}).catch(() => null);
    setBusy(false);
    rows.reload(true);
  };
  return (
    <Card
      title="Updates sent to our team"
      subtitle="Business contact details and summary numbers only - never patient information"
      actions={
        <Button variant="secondary" loading={busy} onClick={sync}>
          Sync now
        </Button>
      }
    >
      <Loadable state={rows}>
        {(r) => (
          <Table
            rows={r}
            rowKey={(x) => String(x.id)}
            columns={[
              {
                key: "event",
                header: "Event",
                render: (x) => LEAD_STATUS_LABEL[x.event] ?? x.event,
              },
              {
                key: "status",
                header: "Status",
                render: (x) => (
                  <Badge
                    tone={x.status === "sent" ? "green" : x.status === "failed" ? "red" : "gray"}
                  >
                    {x.status === "skipped" ? "Skipped – demo mode" : x.status}
                  </Badge>
                ),
              },
              { key: "at", header: "When", render: (x) => dateTime(x.at) },
            ]}
          />
        )}
      </Loadable>
    </Card>
  );
}

type Del = { id: string; status: string; created_at: string; completed_at: string | null };
function Privacy() {
  const { ctx } = useAuth();
  const reqs = useAsync(async () => {
    if (!ctx?.org_id) return [];
    const { data, error } = await supabase
      .from("deletion_requests")
      .select("id,status,created_at,completed_at")
      .eq("org_id", ctx.org_id)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data as Del[];
  }, [ctx?.org_id]);
  const [err, setErr] = useState<string | null>(null);
  const request = async () => {
    if (
      !confirm(
        "Request deletion of all uploaded files, claim data and chart notes? Summary report numbers are kept.",
      )
    )
      return;
    try {
      await rpc("request_deletion");
      reqs.reload(true);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <>
      <Baa embedded />
      <RetentionReadOnly />
      <Card title="Data requests">
        <p className="text-sm text-ink-muted">
          Data deletion requests are reviewed by an admin. De-identified summary report totals are
          retained.
        </p>
        <div className="my-4">
          <LinkButton to="/app/support" variant="secondary">
            Request data export
          </LinkButton>
        </div>
        <p className="settings-unavailable">
          Account closure is not connected to the deletion queue. Contact support to request account
          deletion.
        </p>
        {err && (
          <div className="mt-3">
            <Alert kind="error">{err}</Alert>
          </div>
        )}
        <Loadable state={reqs}>
          {(rows) => (
            <div className="mt-4">
              {rows.map((r) => (
                <div key={r.id} className="mb-2 text-sm">
                  Request from {dateTime(r.created_at)}:{" "}
                  <Badge tone={r.status === "completed" ? "green" : "amber"}>{r.status}</Badge>
                  {r.completed_at && ` on ${dateTime(r.completed_at)}`}
                </div>
              ))}
              {ctx?.role === "practice_owner" &&
                !rows.some((r) => ["pending", "approved"].includes(r.status)) && (
                  <Button variant="danger" onClick={request}>
                    Request data deletion
                  </Button>
                )}
            </div>
          )}
        </Loadable>
      </Card>
    </>
  );
}

function RetentionReadOnly() {
  const state = useAsync(async () => {
    const { data, error } = await supabase
      .from("engine_settings")
      .select("value")
      .eq("key", "retention.days_after_release")
      .maybeSingle();
    if (error) return null;
    return configuredRetentionDays(data?.value);
  }, []);
  return (
    <Card title="Data retention">
      <Loadable state={state}>
        {(days) => (
          <p>
            {days === null
              ? `Approved policy: ${RETENTION_DAYS} days. Configuration is awaiting a reviewed dry-run and approval; contact support.`
              : `${days} days after report release · Managed by your administrator`}
          </p>
        )}
      </Loadable>
    </Card>
  );
}
function Notifications() {
  return (
    <Card title="Email notifications">
      {["Report ready", "Upload problem", "Reminders", "Support replies"].map((type) => (
        <div className="settings-row" key={type}>
          <strong>{type}</strong>
          <Badge>Preferences not connected</Badge>
        </div>
      ))}
      <div className="settings-row">
        <div>
          <strong>Security emails</strong>
          <p>Account protection messages cannot be turned off.</p>
        </div>
        <Badge tone="blue">Always on</Badge>
      </div>
    </Card>
  );
}
function Help() {
  const { appearance, updateAppearance } = useTheme();
  return (
    <Card title="Help">
      <div className="space-y-5">
        <Checkbox
          label="Guided tours"
          checked={appearance.tours}
          onChange={(e) => updateAppearance({ tours: e.target.checked })}
        />
        <LinkButton to="/app/support">Contact support</LinkButton>
        <p>
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </p>
      </div>
    </Card>
  );
}
