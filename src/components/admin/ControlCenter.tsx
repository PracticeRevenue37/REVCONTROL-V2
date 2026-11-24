import { useState, type ReactNode } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronRight,
  Clock3,
  Database,
  FileCheck2,
  LifeBuoy,
  LockKeyhole,
  Mail,
  Pause,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Bell,
  Bug,
  HeartPulse,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast, Toaster } from "sonner";
import { supabase } from "@/lib/supabase";
import { Link } from "@/lib/router-compat";
import { Button } from "@/components/ui";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  ALERT_TYPES,
  countBuckets,
  hourlyLogins,
  percentage,
  type ControlData,
  type EventRow,
  type WindowKey,
} from "@/lib/admin/control-center";

async function request(body: {
  action: string;
  code?: string;
  kind?: string;
}): Promise<ControlData & { message: string }> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Sign in required");
  const res = await fetch("/api/public/admin-control", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error ?? "Admin service unavailable");
  return result;
}
const number = (v: number | null | undefined) => (v == null ? "Unavailable" : v.toLocaleString());
const pct = (v: number | null | undefined) => (v == null ? "No data" : `${v}%`);
const roleNames: Record<string, string> = {
  practice_owner: "Practice owner",
  practice_member: "Practice member",
  coder: "Coder",
  sales: "Sales",
  admin: "Admin",
};
function Empty({ children = "No recorded activity for this period." }: { children?: ReactNode }) {
  return (
    <div className="control-empty">
      <Activity size={23} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}
function Panel({
  title,
  aside,
  children,
  className = "",
  id,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Stable anchor so global search can deep-link to this section. */
  id?: string;
}) {
  return (
    <section className={`control-panel ${className}`} id={id}>
      <div className="control-panel-head">
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
function Range({ value, onChange }: { value: WindowKey; onChange: (v: WindowKey) => void }) {
  return (
    <div className="control-range" aria-label="Time period">
      {(["1D", "1W", "1M"] as const).map((v) => (
        <Button
          key={v}
          variant="ghost"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={value === v ? "selected" : ""}
        >
          {v}
        </Button>
      ))}
    </div>
  );
}
function Spark({ events, danger = false }: { events: EventRow[] | null; danger?: boolean }) {
  if (!events?.length) return <div className="control-spark-empty" aria-label="No trend data" />;
  const values = countBuckets(events, Date.now() - 7 * 864e5, 7, 864e5),
    max = Math.max(...values, 1);
  return (
    <svg
      viewBox="0 0 100 30"
      className={`control-spark ${danger ? "danger" : ""}`}
      role="img"
      aria-label="Recorded events over the last seven days"
    >
      {values.map((v, i) => (
        <rect
          key={i}
          x={i * 14 + 1}
          y={30 - (v / max) * 28}
          width="8"
          height={(v / max) * 28}
          rx="2"
        />
      ))}
    </svg>
  );
}
function KPI({
  title,
  value,
  caption,
  icon: Icon,
  events,
}: {
  title: string;
  value: string;
  caption: string;
  icon: typeof Activity;
  events: EventRow[] | null;
}) {
  return (
    <section className="control-panel control-kpi">
      <div className="control-kpi-title">
        <h2>{title}</h2>
        <span className="control-icon">
          <Icon size={19} />
        </span>
      </div>
      <strong className="control-value">{value}</strong>
      <div className="control-kpi-bottom">
        <p>{caption}</p>
        <Spark events={events} />
      </div>
    </section>
  );
}
function Uploads({ data }: { data: ControlData }) {
  const [range, setRange] = useState<WindowKey>("1M");
  const since = Date.now() - { "1D": 1, "1W": 7, "1M": 30 }[range] * 864e5;
  const rows = data.uploads?.filter((r) => Date.parse(r.at) >= since);
  const categories = [
    { label: "837P", match: /837|claims/i },
    { label: "835", match: /835|remit/i },
    { label: "CSV", match: /csv|charge|aging|ar_|payment|cpt|denial|fee|staff|provider/i },
    { label: "Chart notes", match: /chart|note/i },
  ];
  const counts = categories.map((c) => ({
    label: c.label,
    count: rows?.filter((r) => c.match.test(r.type)).length ?? 0,
  }));
  const max = Math.max(...counts.map((c) => c.count), 1),
    total = counts.reduce((a, c) => a + c.count, 0);
  return (
    <Panel
      title="Uploads by type"
      aside={<Range value={range} onChange={setRange} />}
      className="control-uploads"
    >
      <p className="control-caption">
        {rows
          ? `${total.toLocaleString()} classified uploads · Last ${range === "1D" ? "24 hours" : range === "1W" ? "7 days" : "30 days"}`
          : "Upload records unavailable"}
      </p>
      {total ? (
        <div className="control-upload-bars">
          {counts.map((c) => (
            <div key={c.label}>
              <strong>{c.count}</strong>
              <div className="control-upload-track">
                <div
                  className={c.count === max ? "highest" : ""}
                  style={{ height: `${(c.count / max) * 100}%` }}
                />
              </div>
              <span>{c.label}</span>
            </div>
          ))}
        </div>
      ) : (
        <Empty>
          {rows ? "No classified uploads in this period." : "Upload records unavailable."}
        </Empty>
      )}
      <div className="control-service-grid">
        {data.services.map((s) => (
          <div key={s.label} className="control-service">
            <span>{s.label}</span>
            <strong>
              {pct(s.rate)}
              {s.rate != null &&
                (s.rate === 100 ? (
                  <Check className="control-good" size={15} aria-label="Successful" />
                ) : (
                  <X className="control-bad" size={15} aria-label="Failures recorded" />
                ))}
            </strong>
          </div>
        ))}
      </div>
      <p className="control-caption control-source-note">Recorded outcomes · Last 30 days</p>
    </Panel>
  );
}
const actions = [
  {
    id: "retry",
    label: "Retry stuck audits",
    icon: RefreshCw,
    available: true,
    detail:
      "Resume audits that stopped making progress, including waiting checks with no queue entry for over 15 minutes. Recovery is recorded and shown in admin alerts. Audit calculations are unchanged.",
  },
  {
    id: "reference",
    label: "Reload reference data",
    icon: Database,
    available: true,
    detail:
      "Download and reload the official OIG exclusion list now (the same job that runs monthly). CMS files still need an official upload on Reference data.",
  },
  {
    id: "hourly",
    label: "Run hourly job now",
    icon: Clock3,
    available: true,
    detail:
      "Run the existing hourly job, including upload reminders, alerts and configured retention/deletion processing.",
  },
  {
    id: "emails",
    label: "Resend failed emails",
    icon: Mail,
    available: true,
    detail:
      "Process pending and failed emails within the existing three-attempt limit. Successful emails will not be resent.",
  },
  {
    id: "integrity",
    label: "Verify audit log integrity",
    icon: ShieldCheck,
    available: true,
    detail:
      "Verify every stored hash and previous-row link. Confirmation and the result are recorded in the audit log.",
  },
  {
    id: "test_alert",
    label: "Send test alert",
    icon: Bell,
    available: true,
    detail:
      "Staging/development only: send one test alert of the chosen type to every admin (and Slack when connected). At most one per type per hour.",
  },
  {
    id: "test_error",
    label: "Send test error",
    icon: Bug,
    available: true,
    detail:
      "Send a fixed test error to Sentry to confirm error tracking works. It contains no personal or patient information.",
  },
  {
    id: "pause",
    label: "Pause Audit Guide chat",
    icon: Pause,
    available: true,
    detail:
      "Pause or resume the Audit Guide chat for every practice user. While paused, users are pointed to Support.",
  },
] as const;
function QuickActions({ data }: { data: ControlData }) {
  const [selected, setSelected] = useState<(typeof actions)[number] | null>(null),
    [code, setCode] = useState(""),
    [kind, setKind] = useState<string>(ALERT_TYPES[0].kind);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: request,
    onSuccess: (result) => {
      toast.success(result.message);
      setSelected(null);
      setCode("");
      client.invalidateQueries({ queryKey: ["admin-control"] });
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <Panel title="Quick admin actions" id="quick-admin-actions">
        <div className="control-actions">
          {actions
            .filter((a) => data.actions?.[a.id])
            .map((a) => {
              const label =
                a.id === "pause" && data.chatPaused ? "Resume Audit Guide chat" : a.label;
              return (
                <div key={a.id}>
                  <Button
                    variant="ghost"
                    className="control-action-icon"
                    aria-label={label}
                    title={a.detail}
                    onClick={() => {
                      setCode("");
                      setSelected(a);
                      mutation.reset();
                    }}
                  >
                    <a.icon size={21} />
                  </Button>
                  <span>{label}</span>
                </div>
              );
            })}
        </div>
      </Panel>
      <Dialog
        open={selected != null}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setSelected(null);
        }}
      >
        <DialogContent className="control-dialog">
          <DialogTitle>{selected?.label}</DialogTitle>
          <DialogDescription>{selected?.detail}</DialogDescription>
          {selected?.available ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (selected)
                  mutation.mutate({
                    action: selected.id,
                    code,
                    kind: selected.id === "test_alert" ? kind : undefined,
                  });
              }}
            >
              {selected?.id === "test_alert" && (
                <>
                  <label htmlFor="admin-alert-kind">Alert type</label>
                  <select
                    id="admin-alert-kind"
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    {ALERT_TYPES.map((t) => (
                      <option key={t.kind} value={t.kind}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <label htmlFor="admin-stepup">Confirm with your authenticator code</label>
              <input
                id="admin-stepup"
                required
                pattern="[0-9]{6}"
                maxLength={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
              <p className="control-caption">
                Your action and result will be recorded in the audit log.
              </p>
              {mutation.error && (
                <p role="alert" className="control-bad">
                  {mutation.error.message}
                </p>
              )}
              <div className="control-dialog-actions">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => setSelected(null)}
                  disabled={mutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  loading={mutation.isPending}
                  disabled={code.length !== 6}
                  hint="Enter your 6-digit code"
                >
                  Confirm action
                </Button>
              </div>
            </form>
          ) : (
            <div className="control-dialog-actions">
              <Button variant="secondary" onClick={() => setSelected(null)}>
                Close
              </Button>
              {selected?.id === "reference" && (
                <Link to="/admin/reference">
                  Open Reference data <ChevronRight size={14} />
                </Link>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
function MfaPanel({ data }: { data: ControlData }) {
  const users = data.users,
    rate = users ? percentage(users.enabled, users.total) : null;
  return (
    <Panel title="MFA enabled users" aside={<LockKeyhole size={17} />}>
      {users ? (
        <>
          <div className="control-mfa-number">
            <strong>
              {users.enabled} <span>of {users.total} users</span>
            </strong>
            <b>{pct(rate)}</b>
          </div>
          <div
            className="control-mfa-dots"
            aria-label={`${users.enabled} enabled, ${users.total - users.enabled} without MFA`}
          >
            {Array.from({ length: Math.min(users.total, 100) }, (_, i) => (
              <span key={i} className={i < users.enabled ? "enabled" : ""} />
            ))}
          </div>
          {users.total > 100 && <p className="control-caption">First 100 users represented</p>}
          <h3>Users without MFA by role</h3>
          <ul className="control-role-list">
            {users.roles.map((r) => (
              <li key={r.role}>
                <span>{roleNames[r.role]}</span>
                <strong>{r.withoutMfa}</strong>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty>User and MFA records unavailable.</Empty>
      )}
    </Panel>
  );
}
function LoginPanel({ data }: { data: ControlData }) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const move = (n: number) => {
    const d = new Date(`${date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    setDate(d.toISOString().slice(0, 10));
  };
  const logins = data.security?.logins ?? null;
  const hours = logins ? hourlyLogins(logins, date) : [];
  const tiles = Array.from({ length: 12 }, (_, i) => ({
    start: i * 2,
    ok: (hours[i * 2]?.ok ?? 0) + (hours[i * 2 + 1]?.ok ?? 0),
    failed: (hours[i * 2]?.failed ?? 0) + (hours[i * 2 + 1]?.failed ?? 0),
  }));
  const max = Math.max(1, ...tiles.map((t) => t.ok + t.failed));
  const level = (n: number) => (n === 0 ? 0 : n / max > 0.75 ? 3 : n / max > 0.4 ? 2 : 1);
  const label = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
  const dayTotal = tiles.reduce((a, t) => a + t.ok, 0),
    dayFailed = tiles.reduce((a, t) => a + t.failed, 0);
  return (
    <Panel
      title="Login activity"
      id="login-activity"
      aside={
        <div className="control-date">
          <Button variant="ghost" aria-label="Previous day" onClick={() => move(-1)}>
            <ArrowLeft size={15} />
          </Button>
          <input
            aria-label="Login activity date"
            type="date"
            value={date}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
          <Button
            variant="ghost"
            aria-label="Next day"
            disabled={date >= new Date().toISOString().slice(0, 10)}
            hint="Already showing today"
            onClick={() => move(1)}
          >
            <ArrowRight size={15} />
          </Button>
          <Button variant="ghost" onClick={() => setDate(new Date().toISOString().slice(0, 10))}>
            Today
          </Button>
        </div>
      }
    >
      {logins ? (
        <>
          <div className="control-hour-tiles control-hour-tiles-12">
            {tiles.map((t) => (
              <div
                key={t.start}
                aria-label={`${label(t.start)} to ${label((t.start + 2) % 24)} UTC: ${t.ok} successful, ${t.failed} failed sign-ins`}
              >
                <span>{label(t.start)}</span>
                <strong>{t.ok + t.failed}</strong>
                <small>{t.failed ? `${t.failed} failed` : "No failures"}</small>
                <div className={`level-${level(t.ok + t.failed)}`} />
              </div>
            ))}
          </div>
          <div className="control-legend">
            {["None", "Low", "Medium", "Peak"].map((v, i) => (
              <span key={v}>
                <i className={`level-${i}`} />
                {v}
              </span>
            ))}
            <span>2-hour blocks · UTC</span>
          </div>
          <p className="control-caption">
            {dayTotal.toLocaleString()} successful and {dayFailed.toLocaleString()} failed sign-ins
            on this day · recorded since security event tracking started (last 30 days kept here).
          </p>
        </>
      ) : (
        <Empty>Login records unavailable.</Empty>
      )}
    </Panel>
  );
}
type QueueRow = {
  id: string;
  run_id: string;
  practice: string;
  engine: string;
  status: "queued" | "running";
  attempts: number;
  queued_at: string;
  started_at: string | null;
  next_attempt_at: string | null;
  age_seconds: number;
  error_code: string | null;
};
export function formatAge(seconds: number): string {
  if (seconds < 60) return `${Math.max(0, seconds)} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  return `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;
}
/** Admin -> Background jobs: queued and running audit jobs with their age (admin-only database function). */
function AuditQueuePanel() {
  const q = useQuery({
    queryKey: ["admin-audit-queue"],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_audit_queue" as never);
      if (error) throw new Error("Audit queue unavailable");
      return (data ?? []) as unknown as QueueRow[];
    },
  });
  const rows = q.data ?? [];
  const running = rows.filter((r) => r.status === "running").length;
  return (
    <Panel title="Background jobs · audit queue" id="background-jobs" aside={<Clock3 size={17} aria-hidden="true" />}>
      {q.isPending ? (
        <Empty>Loading queue…</Empty>
      ) : q.error ? (
        <p role="alert">Audit queue unavailable.</p>
      ) : !rows.length ? (
        <Empty>No audit jobs waiting or running.</Empty>
      ) : (
        <>
          <p className="control-caption">
            {rows.length - running} queued · {running} running · refreshes every 15 seconds
          </p>
          <div className="overflow-x-auto">
            <table className="control-table">
              <thead>
                <tr>
                  <th scope="col">Practice</th>
                  <th scope="col">Step</th>
                  <th scope="col">Status</th>
                  <th scope="col">Age</th>
                  <th scope="col">Tries</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.practice}</td>
                    <td>{r.engine.replace(/^_/, "")}</td>
                    <td>
                      {r.status === "running"
                        ? "Running"
                        : r.next_attempt_at && new Date(r.next_attempt_at) > new Date()
                          ? "Waiting to retry"
                          : "Queued"}
                      {r.error_code === "ENGINE_TIMEOUT" ? " (last try stopped after 5 min)" : ""}
                    </td>
                    <td className={r.age_seconds > 900 ? "control-bad" : ""}>
                      {formatAge(r.age_seconds)}
                    </td>
                    <td>{r.attempts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );
}
function HealthPanel({ data }: { data: ControlData }) {
  const h = data.health;
  const words: Record<string, string> = {
    ok: "Working",
    degraded: "Degraded",
    down: "Down",
    not_configured: "Not connected",
    no_calls: "No calls yet",
  };
  const rows = h
    ? ([
        { k: "database", l: "Database" },
        { k: "storage", l: "File storage" },
        { k: "ai", l: "AI service" },
        { k: "email", l: "Email provider" },
        { k: "queue", l: "Audit queue" },
      ] as const)
    : [];
  return (
    <Panel title="Service health" id="service-health" aside={<HeartPulse size={17} />}>
      {h ? (
        <>
          <ul className="control-role-list">
            {rows.map((r) => (
              <li key={r.k}>
                <span>{r.l}</span>
                <strong
                  className={
                    h.checks[r.k] === "ok"
                      ? "control-good"
                      : h.checks[r.k] === "not_configured"
                        ? ""
                        : "control-bad"
                  }
                >
                  {words[h.checks[r.k]]}
                </strong>
              </li>
            ))}
          </ul>
          <p className="control-caption">
            Queue:{" "}
            {h.queue
              ? `${h.queue.waiting} waiting · ${h.queue.running} running · ${h.queue.waitingOver15m} waiting over 15 min`
              : "unavailable"}{" "}
            · Email delivery 24h:{" "}
            {h.emailDelivery24h == null ? "no emails" : `${h.emailDelivery24h}%`}
          </p>
          <p className="control-caption">
            Overall: {words[h.status]} · same data as the uptime check at /api/public/health
          </p>
        </>
      ) : (
        <Empty>Health check unavailable.</Empty>
      )}
      <h3>Audit costs &amp; AI response time</h3>
      <dl className="control-role-list" aria-label="Audit costs and AI response time">
        {[
          { label: "Tier 1 · narrative cost / audit", value: data.auditCosts?.tier1PerAudit },
          { label: "Tier 2 · AI + coder cost / audit", value: data.auditCosts?.tier2PerAudit },
          { label: "Tier 2 · AI cost / audit", value: data.auditCosts?.tier2AiPerAudit },
          { label: "Tier 2 · coder cost / audit", value: data.auditCosts?.tier2CoderPerAudit },
        ].map((metric) => (
          <div key={metric.label} className="flex flex-wrap justify-between gap-2 py-2">
            <dt>{metric.label}</dt>
            <dd className="font-semibold">
              {metric.value == null
                ? "No data yet"
                : metric.value.toLocaleString("en-US", {
                    style: "currency",
                    currency: "USD",
                    minimumFractionDigits: 4,
                    maximumFractionDigits: 4,
                  })}
            </dd>
          </div>
        ))}
        <div className="flex flex-wrap justify-between gap-2 py-2">
          <dt>AI p95 · recorded chart reviews</dt>
          <dd className="font-semibold">
            {data.aiMetrics?.p95Ms == null
              ? "No data yet"
              : `${data.aiMetrics.p95Ms.toLocaleString()} ms`}
          </dd>
        </div>
      </dl>
      <p className="control-caption">
        Last 30 days · configured rates · {data.auditCosts?.measuredAudits ?? 0} of{" "}
        {data.auditCosts?.eligibleAudits ?? 0} completed Tier 2 audits measured ·{" "}
        {data.aiMetrics?.latencySamples ?? 0} latency samples
      </p>
      <p className="control-caption">
        Tier 1 narrative tokens are not recorded. Tier 2 uses recorded tokens and active coder
        minutes; failed-call billing is not fully captured.
      </p>
    </Panel>
  );
}
function AuditsPanel({ data }: { data: ControlData }) {
  const [range, setRange] = useState<WindowKey>("1M");
  const n = range === "1D" ? 1 : range === "1W" ? 7 : 30;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - n + 1);
  const counts = data.audits ? countBuckets(data.audits, start.getTime(), n, 864e5) : [];
  const points = counts.map((count, i) => ({
    date: new Date(start.getTime() + i * 864e5).toISOString().slice(5, 10),
    count,
  }));
  return (
    <Panel title="Audits run per day" aside={<Range value={range} onChange={setRange} />}>
      <p className="control-caption">Completed and failed runs · UTC</p>
      {counts.some(Boolean) ? (
        <div className="control-area">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ left: -20, right: 8, top: 16, bottom: 0 }}>
              <defs>
                <linearGradient id="control-audit-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--control-teal)" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="var(--control-teal)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--control-line)" strokeDasharray="4 4" />
              <XAxis
                dataKey="date"
                tick={{ fill: "var(--control-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                minTickGap={25}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "var(--control-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <div className="control-chart-tip">
                      {label}
                      <br />
                      {payload[0].value} audit runs
                    </div>
                  ) : null
                }
              />
              <Area
                type="monotone"
                dataKey="count"
                stroke="var(--control-teal)"
                strokeWidth={2.5}
                fill="url(#control-audit-fill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <Empty>
          {data.audits ? "No finished runs in this period." : "Audit run records unavailable."}
        </Empty>
      )}
      <div className="control-security">
        <h3>Security &amp; compliance</h3>
        {[
          {
            label: "Failed logins",
            caption: "Last 24 hours",
            value: data.security?.failed24h,
            events: data.security?.failedEvents,
          },
          {
            label: "Suspicious alerts",
            caption: "Last 24 hours",
            value: data.security?.suspicious,
            events: null,
          },
          {
            label: "Locked accounts",
            caption: "Locked right now",
            value: data.security?.locked,
            events: data.security?.lockEvents,
          },
        ].map((r) => (
          <Link key={r.label} to="/admin/security" className="control-security-row">
            <strong>{r.value == null ? "—" : r.value.toLocaleString()}</strong>
            <span>
              <b>{r.label}</b>
              <small>
                {r.caption}
                {r.value == null ? " · Unavailable" : ""}
              </small>
            </span>
            <Spark events={r.events ?? null} danger />
            <ChevronRight size={15} />
          </Link>
        ))}
      </div>
    </Panel>
  );
}
function RoleDistribution({ data }: { data: ControlData }) {
  return (
    <Panel title="User roles distribution">
      {data.users?.total ? (
        <>
          <div
            className="control-role-bar"
            role="img"
            aria-label={data.users.roles.map((r) => `${roleNames[r.role]} ${r.count}`).join(", ")}
          >
            {data.users.roles.map((r, i) => (
              <span
                key={r.role}
                className={`role-${i}`}
                style={{ flexGrow: r.count }}
                title={`${roleNames[r.role]}: ${r.count}`}
              />
            ))}
          </div>
          <div className="control-role-counts">
            {data.users.roles.map((r, i) => (
              <div key={r.role}>
                <span>
                  <i className={`role-${i}`} />
                  {roleNames[r.role]}
                </span>
                <strong>{r.count}</strong>
              </div>
            ))}
          </div>
        </>
      ) : (
        <Empty>{data.users ? "No user records." : "User records unavailable."}</Empty>
      )}
    </Panel>
  );
}
function Heatmap({ data }: { data: ControlData }) {
  const sources = [
    {
      label: "Email",
      events: data.services.find((s) => s.label === "Email delivery")?.events ?? null,
    },
    { label: "AI", events: data.ai?.events ?? null },
    { label: "Parser", events: data.services.find((s) => s.label === "Parser")?.events ?? null },
    { label: "Storage", events: null },
    {
      label: "Reference reload",
      events: data.services.find((s) => s.label === "OIG reload")?.events ?? null,
    },
  ];
  const start = new Date(data.generatedAt).getTime() - 864e5;
  return (
    <Panel title="Integration errors (24h)" aside={<ShieldAlert size={17} />}>
      <div className="control-heatmap">
        {sources.map((s) => {
          const errors = s.events?.filter((e) => !e.ok),
            counts = errors ? countBuckets(errors, start, 24, 36e5) : null;
          const max = Math.max(...(counts ?? []), 1);
          return (
            <div className="control-heat-row" key={s.label}>
              <span>{s.label}</span>
              <div>
                {Array.from({ length: 24 }, (_, i) => {
                  const count = counts?.[i];
                  return (
                    <span
                      tabIndex={0}
                      key={i}
                      className={`heat-cell ${count == null ? "unavailable" : count === 0 ? "level-0" : count / max > 0.66 ? "level-3" : count / max > 0.33 ? "level-2" : "level-1"}`}
                      title={
                        count == null
                          ? `${s.label}: telemetry not connected`
                          : `${new Date(start + i * 36e5).toISOString().slice(11, 16)} UTC · ${count} errors · ${count ? "OPERATION_FAILED" : "NONE"}`
                      }
                      aria-label={
                        count == null
                          ? `${s.label}, hour ${i + 1}, unavailable`
                          : `${s.label}, hour ${i + 1}, ${count} errors`
                      }
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="control-legend">
        <span>
          <i className="level-0" />0 errors
        </span>
        <span>
          <i className="level-3" />
          Most errors
        </span>
        <span>
          <i className="unavailable" />
          Not connected
        </span>
      </div>
      <p className="control-caption">
        Recorded outcomes by creation time; not a complete attempt log.
      </p>
    </Panel>
  );
}
const when = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "never";
function aiValue(d: ControlData) {
  return !d.ai
    ? "Unavailable"
    : (
        {
          connected: "Connected",
          error: "Error",
          no_calls: "No calls yet",
          not_configured: "Not configured",
          unavailable: "Unavailable",
        } as const
      )[d.ai.status];
}
function aiCaption(d: ControlData) {
  if (!d.ai) return "AI monitoring unavailable";
  if (d.ai.status === "not_configured")
    return "Claude API key not set · chart review and summaries unavailable";
  const latest = d.ai.events?.[0];
  if (latest?.connectionTest)
    return `Connection test ${when(latest.at)} · ${latest.ok ? "accepted" : "failed"} · chart quality not verified`;
  return `Last success ${when(d.ai.lastSuccess)}${d.ai.status === "error" ? ` · last error ${when(d.ai.lastError)}` : ""} · chart review + narrative`;
}
function jobValue(d: ControlData) {
  return !d.jobs
    ? "Unavailable"
    : d.jobs.lastOk == null
      ? "No runs yet"
      : d.jobs.lastOk
        ? "Healthy"
        : "Last run failed";
}
function jobCaption(d: ControlData) {
  return d.jobs
    ? `Hourly · last run ${when(d.jobs.lastRun)} · next ${when(d.jobs.nextRun)}`
    : "Job history unavailable";
}
export function ControlCenter() {
  const query = useQuery<ControlData>({
    queryKey: ["admin-control"],
    queryFn: () => request({ action: "metrics" }),
    refetchInterval: 60000,
  });
  const data = query.data;
  return (
    <div className="control-center">
      <Toaster position="bottom-right" richColors />
      <div className="control-header">
        <div>
          <div className="control-breadcrumb">
            REVCONTROL <ChevronRight size={12} /> Administration <ChevronRight size={12} /> Overview
          </div>
          <h1>Admin Control Center</h1>
          <p>Operations, access &amp; service health</p>
        </div>
        <div className="control-header-chips">
          <span>
            <Users size={14} className="control-good" />
            Active users {number(data?.users?.active)}
            <small>24h</small>
          </span>
          <Link to="/admin/security">
            <ShieldAlert size={14} className="control-bad" />
            Security alerts {data?.security ? data.security.suspicious : "—"}
          </Link>
          <b className="control-production">Production</b>
        </div>
      </div>
      {query.isPending && <Empty>Loading operational records…</Empty>}
      {query.error && (
        <Panel title="Monitoring unavailable">
          <p role="alert">{query.error.message}</p>
          <Button onClick={() => query.refetch()} className="mt-4">
            Try again
          </Button>
        </Panel>
      )}
      {data && (
        <>
          <div className="control-kpi-grid">
            <KPI
              title="Audit engine"
              value={pct(data.auditRate)}
              caption="Success rate · Last 30 days"
              icon={Activity}
              events={data.audits}
            />
            <KPI
              title="AI service"
              value={aiValue(data)}
              caption={aiCaption(data)}
              icon={Bot}
              events={data.ai?.events ?? null}
            />
            <KPI
              title="Open support tickets"
              value={number(data.support?.open)}
              caption={
                data.support
                  ? `${data.support.waiting} waiting for support`
                  : "Support records unavailable"
              }
              icon={LifeBuoy}
              events={null}
            />
            <KPI
              title="Background jobs"
              value={jobValue(data)}
              caption={jobCaption(data)}
              icon={Clock3}
              events={data.jobs?.events ?? null}
            />
          </div>
          <div className="control-two-column">
            <Uploads data={data} />
            <div className="control-stack">
              <MfaPanel data={data} />
              <QuickActions data={data} />
            </div>
          </div>
          <LoginPanel data={data} />
          <AuditQueuePanel />
          <div className="control-two-column control-bottom">
            <AuditsPanel data={data} />
            <div className="control-stack">
              <HealthPanel data={data} />
              <RoleDistribution data={data} />
              <Heatmap data={data} />
            </div>
          </div>
          <details className="control-data-status">
            <summary>Data availability · {data.unavailable.length} monitoring gaps</summary>
            <ul>
              {data.unavailable.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <p>Updated {new Date(data.generatedAt).toLocaleString()} · Aggregate records only</p>
          </details>
        </>
      )}
    </div>
  );
}
