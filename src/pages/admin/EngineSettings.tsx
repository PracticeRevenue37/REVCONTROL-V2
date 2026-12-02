import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateTime } from "@/lib/format";
import {
  DEFAULT_BUSINESS_HOURS,
  DEFAULT_FEDERAL_HOLIDAYS,
  validateBusinessHours,
  validateFederalHolidays,
  type BusinessHoursConfig,
} from "@/lib/support-sla";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Input,
  Field,
  Loadable,
  Modal,
  PageHeader,
  Select,
  Table,
  Tabs,
  Textarea,
} from "@/components/ui";

type Setting = { key: string; value: unknown; description: string | null; updated_at: string };
type Fix = { engine: string; category: string; text: string };
type Rule = {
  id: string;
  specialty: string;
  rule_key: string;
  definition: Record<string, unknown>;
  severity: string;
  active: boolean;
  version: string;
};

/** Thresholds, benchmarks, overturn / collectability rates, fix templates and specialty rules (PRD 8, 8.12, 10.5, 12.3). */
export default function EngineSettings() {
  const [tab, setTab] = useState<"settings" | "fixes" | "rules" | "rates" | "support" | "deadlines">("settings");
  return (
    <div>
      <PageHeader
        title="Engine settings"
        subtitle="Changes apply to the next audit run and are written to the audit log"
      />
      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          ["settings", "Thresholds"],
          ["fixes", "Fix templates"],
          ["rules", "Specialty rules"],
          ["rates", "Win rates"],
          ["support", "Support hours"],
          ["deadlines", "Payer deadlines"],
        ]}
      />
      {tab === "settings" && <Settings />}
      {tab === "fixes" && <Fixes />}
      {tab === "rules" && <Rules />}
      {tab === "rates" && <WinRates />}
      {tab === "support" && <SupportHoursSettings />}
      {tab === "deadlines" && <PayerDeadlines />}
    </div>
  );
}

type RateRow = {
  id: string;
  org_id: string;
  practice: string;
  payer: string;
  category: string;
  closed: number;
  overturned: number;
  suggested_rate: number;
  status: string;
  computed_at: string;
  decided_at: string | null;
};

/** Suggested appeal overturn rates. The denials estimate reads a rate only after an admin approves it here. */
function WinRates() {
  const state = useAsync(async () => (await rpc("admin_overturn_rates")) as RateRow[], []);
  const [decision, setDecision] = useState<{
    row: RateRow;
    action: "approved" | "dismissed";
  } | null>(null);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const save = async () => {
    if (!decision) return;
    setMsg(null);
    try {
      await rpc("admin_decide_overturn_rate", {
        p_id: decision.row.id,
        p_decision: decision.action,
        p_note: note,
      });
      setDecision(null);
      setNote("");
      setMsg({
        kind: "success",
        text:
          decision.action === "approved"
            ? "Rate approved. ALL practices' future audits use it for the recoverable-denials estimate."
            : "Suggestion dismissed.",
      });
      state.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  return (
    <Card
      title="Suggested overturn rates"
      subtitle="Global — applies to all practices' future estimates. Confirm before approving."
    >
      {msg && (
        <div className="mb-3">
          <Alert kind={msg.kind}>{msg.text}</Alert>
        </div>
      )}
      <Loadable state={state}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No suggestions yet. They appear once a practice has enough closed appeals and the
              switch is on for it.
            </p>
          ) : (
            <Table
              rows={rows}
              rowKey={(r) => r.id}
              columns={[
                { key: "practice", header: "Practice" },
                { key: "payer", header: "Payer" },
                { key: "category", header: "Category" },
                { key: "closed", header: "Closed appeals" },
                {
                  key: "rate",
                  header: "Suggested rate",
                  render: (r) =>
                    `${Math.round(r.suggested_rate * 1000) / 10}% (${r.overturned}/${r.closed})`,
                },
                {
                  key: "status",
                  header: "Status",
                  render: (r) => (
                    <Badge
                      tone={
                        r.status === "approved"
                          ? "green"
                          : r.status === "dismissed"
                            ? "gray"
                            : "amber"
                      }
                    >
                      {r.status}
                    </Badge>
                  ),
                },
                {
                  key: "a",
                  header: "",
                  render: (r) =>
                    r.status === "suggested" && (
                      <div className="flex gap-2">
                        <Button
                          className="!py-1"
                          onClick={() => {
                            setDecision({ row: r, action: "approved" });
                            setNote("");
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          className="!py-1"
                          variant="secondary"
                          onClick={() => {
                            setDecision({ row: r, action: "dismissed" });
                            setNote("");
                          }}
                        >
                          Dismiss
                        </Button>
                      </div>
                    ),
                },
              ]}
            />
          )
        }
      </Loadable>
      <Modal
        open={!!decision}
        onClose={() => setDecision(null)}
        title={decision?.action === "approved" ? "Approve this rate?" : "Dismiss this suggestion?"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDecision(null)}>
              Cancel
            </Button>
            <Button
              onClick={save}
              disabled={!note.trim()}
              hint={!note.trim() ? "Enter a short reason" : undefined}
            >
              Confirm
            </Button>
          </>
        }
      >
        {decision && (
          <div className="space-y-3 text-sm">
            <p>
              {decision.row.practice} · {decision.row.payer} · {decision.row.category}: suggested{" "}
              {Math.round(decision.row.suggested_rate * 1000) / 10}% from {decision.row.closed}{" "}
              closed appeals.
            </p>
            {decision.action === "approved" && (
              <p>
                Global — applies to all practices' future estimates. Confirm before approving.
                Approving changes estimates for ALL practices. Finished reports never change.
              </p>
            )}
            <label className="label" htmlFor="rate-note">
              Reason (max 140 characters)
            </label>
            <Input
              id="rate-note"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        )}
      </Modal>
    </Card>
  );
}

function Settings() {
  const s = useAsync(async () => {
    const { data, error } = await supabase.from("engine_settings").select("*").order("key");
    if (error) throw error;
    return (data as Setting[]).filter(
      (row) =>
        ![
          "retention.days_after_release",
          "uploads.accept_real",
          "support.business_hours",
          "support.federal_holidays",
        ].includes(row.key),
    );
  }, []);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const save = async (k: string) => {
    setMsg(null);
    try {
      let v: unknown = vals[k];
      try {
        v = JSON.parse(vals[k]);
      } catch {
        /* plain string */
      }
      if (!reason.trim()) throw new Error("Enter a reason for this change.");
      await rpc("admin_set_setting", { p_key: k, p_value: v }, { authenticatorOnly: true });
      setMsg({ kind: "success", text: `${k} saved.` });
      s.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  return (
    <Card>
      <label className="label" htmlFor="engine-setting-reason">
        Reason (no patient information or secrets)
      </label>
      <Input
        id="engine-setting-reason"
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      {msg && (
        <div className="mb-3">
          <Alert kind={msg.kind}>{msg.text}</Alert>
        </div>
      )}
      <Loadable state={s}>
        {(rows) => (
          <Table
            rows={rows}
            rowKey={(r) => r.key}
            columns={[
              {
                key: "key",
                header: "Setting",
                className: "min-w-[200px]",
                render: (r) => (
                  <>
                    <div className="font-mono text-xs">{r.key}</div>
                    <div className="text-xs text-slate-500">{r.description}</div>
                  </>
                ),
              },
              {
                key: "value",
                header: "Value",
                className: "min-w-[160px]",
                render: (r) => (
                  <Input
                    aria-label={`Value for ${r.key}`}
                    className="max-w-[240px] font-mono"
                    value={vals[r.key] ?? JSON.stringify(r.value)}
                    onChange={(e) => setVals({ ...vals, [r.key]: e.target.value })}
                  />
                ),
              },
              {
                key: "updated_at",
                header: "Updated",
                className: "min-w-[160px]",
                render: (r) => dateTime(r.updated_at),
              },
              {
                key: "s",
                header: "",
                className: "min-w-[100px] whitespace-nowrap",
                render: (r) =>
                  vals[r.key] !== undefined && (
                    <Button
                      className="!py-1 min-w-[96px] whitespace-nowrap"
                      onClick={() => save(r.key)}
                    >
                      Save
                    </Button>
                  ),
              },
            ]}
          />
        )}
      </Loadable>
    </Card>
  );
}

const WEEKDAYS: [number, string][] = [
  [1, "Mon"],
  [2, "Tue"],
  [3, "Wed"],
  [4, "Thu"],
  [5, "Fri"],
  [6, "Sat"],
  [7, "Sun"],
];
const TIMEZONE_OPTIONS: [string, string][] = [
  ["America/New_York", "US Eastern (America/New_York)"],
  ["America/Chicago", "US Central (America/Chicago)"],
  ["America/Denver", "US Mountain (America/Denver)"],
  ["America/Los_Angeles", "US Pacific (America/Los_Angeles)"],
];
const pad2 = (n: number) => String(n).padStart(2, "0");

function SupportHoursSettings() {
  const loaded = useAsync(async () => {
    const { data, error } = await supabase
      .from("engine_settings")
      .select("key,value,updated_at")
      .in("key", ["support.business_hours", "support.federal_holidays"]);
    if (error) throw error;
    const rows = (data ?? []) as Setting[];
    const hoursRow = rows.find((r) => r.key === "support.business_hours");
    const holidaysRow = rows.find((r) => r.key === "support.federal_holidays");
    return {
      hours: validateBusinessHours(hoursRow?.value) ?? DEFAULT_BUSINESS_HOURS,
      holidays: validateFederalHolidays(holidaysRow?.value) ?? DEFAULT_FEDERAL_HOLIDAYS,
      installed: Boolean(hoursRow && holidaysRow),
    };
  }, []);
  const [hours, setHours] = useState<BusinessHoursConfig>(DEFAULT_BUSINESS_HOURS);
  const [holidays, setHolidays] = useState<string[]>(DEFAULT_FEDERAL_HOLIDAYS);
  const [newDate, setNewDate] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!loaded.data) return;
    setHours(loaded.data.hours);
    setHolidays(loaded.data.holidays);
  }, [loaded.data]);

  const toggleDay = (day: number) => {
    const next = hours.days.includes(day)
      ? hours.days.filter((d) => d !== day)
      : [...hours.days, day].sort((a, b) => a - b);
    setHours({ ...hours, days: next });
  };
  const setTime = (which: "start" | "end", val: string) => {
    const [h, m] = val.split(":").map(Number);
    if (!Number.isInteger(h) || !Number.isInteger(m)) return;
    setHours(
      which === "start"
        ? { ...hours, start_hour: h, start_minute: m }
        : { ...hours, end_hour: h, end_minute: m },
    );
  };
  const addHoliday = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
    setHolidays([...new Set([...holidays, newDate])].sort());
    setNewDate("");
  };
  const saveKey = async (key: "support.business_hours" | "support.federal_holidays") => {
    setMsg(null);
    if (!reason.trim()) return setMsg({ kind: "error", text: "Enter a reason for this change." });
    const payload =
      key === "support.business_hours"
        ? validateBusinessHours(hours)
        : validateFederalHolidays(holidays);
    if (!payload)
      return setMsg({
        kind: "error",
        text:
          key === "support.business_hours"
            ? "Choose at least one working day and ensure end time is after start time."
            : "Every holiday must be a valid YYYY-MM-DD date.",
      });
    setBusy(true);
    try {
      await rpc("admin_set_setting", { p_key: key, p_value: payload }, { authenticatorOnly: true });
      setMsg({
        kind: "success",
        text:
          key === "support.business_hours"
            ? "Support business hours saved."
            : "US federal holidays saved.",
      });
      loaded.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Loadable state={loaded}>
      {() => (
        <div className="space-y-4">
          <Card
            title="Support ticket business hours & US federal holidays"
            subtitle="Used to calculate Urgent (4 business hours), High (1 day), Normal (3 days) and Low (5 days) due times."
          >
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="support-hours-reason">
                  Reason (no patient information or secrets)
                </label>
                <Input
                  id="support-hours-reason"
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label" htmlFor="support-tz">
                    Timezone
                  </label>
                  <Select
                    id="support-tz"
                    value={hours.timezone}
                    onChange={(e) => setHours({ ...hours, timezone: e.target.value })}
                    options={TIMEZONE_OPTIONS}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="support-start">
                    Start time
                  </label>
                  <Input
                    id="support-start"
                    type="time"
                    value={`${pad2(hours.start_hour)}:${pad2(hours.start_minute)}`}
                    onChange={(e) => setTime("start", e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="support-end">
                    End time
                  </label>
                  <Input
                    id="support-end"
                    type="time"
                    value={`${pad2(hours.end_hour)}:${pad2(hours.end_minute)}`}
                    onChange={(e) => setTime("end", e.target.value)}
                  />
                </div>
              </div>
              <div>
                <div className="label mb-1">Business days</div>
                <div className="flex flex-wrap gap-3">
                  {WEEKDAYS.map(([d, label]) => (
                    <Checkbox
                      key={d}
                      label={label}
                      checked={hours.days.includes(d)}
                      onChange={() => toggleDay(d)}
                    />
                  ))}
                </div>
              </div>
              <Button onClick={() => saveKey("support.business_hours")} loading={busy}>
                Save business hours
              </Button>
            </div>
          </Card>
          <Card title="US federal holidays" subtitle="Excluded from support due-time calculations.">
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label className="label" htmlFor="support-holiday-date">
                    Add holiday date
                  </label>
                  <Input
                    id="support-holiday-date"
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                  />
                </div>
                <Button variant="secondary" onClick={addHoliday} disabled={!newDate}>
                  Add date
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {holidays.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-xs font-mono"
                  >
                    {d}
                    <button
                      type="button"
                      aria-label={`Remove holiday ${d}`}
                      onClick={() => setHolidays(holidays.filter((x) => x !== d))}
                      className="text-ink-muted hover:text-ink-heading"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <Button onClick={() => saveKey("support.federal_holidays")} loading={busy}>
                Save holidays
              </Button>
            </div>
          </Card>
        </div>
      )}
    </Loadable>
  );
}

function Fixes() {
  const f = useAsync(async () => {
    const { data, error } = await supabase
      .from("fix_templates")
      .select("engine,category,text")
      .order("engine");
    if (error) throw error;
    return data as Fix[];
  }, []);
  const [edit, setEdit] = useState<Fix | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    try {
      await rpc("admin_save_fix_template", {
        p_engine: edit!.engine,
        p_category: edit!.category,
        p_text: edit!.text,
      });
      setEdit(null);
      f.reload(true);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <Card
      actions={
        <Button
          variant="secondary"
          onClick={() => setEdit({ engine: "", category: "*", text: "" })}
        >
          Add template
        </Button>
      }
    >
      <Loadable state={f}>
        {(rows) => (
          <Table
            rows={rows}
            rowKey={(r) => r.engine + r.category}
            onRowClick={(r) => setEdit(r)}
            columns={[
              { key: "engine", header: "Engine" },
              { key: "category", header: "Category" },
              { key: "text", header: "One-line fix" },
            ]}
          />
        )}
      </Loadable>
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title="Fix template"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button onClick={save}>Save</Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-3">
            {err && <Alert kind="error">{err}</Alert>}
            <div className="grid grid-cols-2 gap-3">
              <Input
                placeholder="engine"
                value={edit.engine}
                onChange={(e) => setEdit({ ...edit, engine: e.target.value })}
              />
              <Input
                placeholder="category or *"
                value={edit.category}
                onChange={(e) => setEdit({ ...edit, category: e.target.value })}
              />
            </div>
            <Textarea
              rows={3}
              value={edit.text}
              onChange={(e) => setEdit({ ...edit, text: e.target.value })}
              placeholder="Leave empty to delete"
            />
          </div>
        )}
      </Modal>
    </Card>
  );
}

function Rules() {
  const r = useAsync(async () => {
    const { data, error } = await supabase.from("specialty_rules").select("*").order("rule_key");
    if (error) throw error;
    return data as Rule[];
  }, []);
  const [edit, setEdit] = useState<(Rule & { json: string }) | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    try {
      await rpc("admin_save_specialty_rule", {
        p_id: edit!.id,
        p_active: edit!.active,
        p_definition: JSON.parse(edit!.json),
        p_severity: edit!.severity,
      });
      setEdit(null);
      r.reload(true);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <Card subtitle="Rules are data: the coding lead validates each one before launch">
      <Loadable state={r}>
        {(rows) => (
          <Table
            rows={rows}
            rowKey={(x) => x.id}
            onRowClick={(x) => setEdit({ ...x, json: JSON.stringify(x.definition, null, 2) })}
            columns={[
              {
                key: "rule_key",
                header: "Rule",
                render: (x) => (
                  <>
                    <div className="font-medium">{x.rule_key}</div>
                    <div className="text-xs text-slate-500">{String(x.definition.title ?? "")}</div>
                  </>
                ),
              },
              { key: "specialty", header: "Specialty" },
              { key: "version", header: "Version" },
              { key: "severity", header: "Severity" },
              {
                key: "active",
                header: "",
                render: (x) => (
                  <Badge tone={x.active ? "green" : "gray"}>{x.active ? "Active" : "Off"}</Badge>
                ),
              },
            ]}
          />
        )}
      </Loadable>
      <Modal
        wide
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.rule_key ?? ""}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button onClick={save}>Save</Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-3">
            {err && <Alert kind="error">{err}</Alert>}
            <div className="flex gap-4">
              <Checkbox
                label="Active"
                checked={edit.active}
                onChange={(e) => setEdit({ ...edit, active: e.target.checked })}
              />
              <Select
                className="max-w-[160px]"
                value={edit.severity}
                onChange={(e) => setEdit({ ...edit, severity: e.target.value })}
                options={["low", "medium", "high", "critical"]}
              />
            </div>
            <Textarea
              rows={14}
              className="font-mono text-xs"
              value={edit.json}
              onChange={(e) => setEdit({ ...edit, json: e.target.value })}
            />
          </div>
        )}
      </Modal>
    </Card>
  );
}


function PayerDeadlines() {
  const practices = useAsync(async () => {
    const res = await supabase.from("organizations").select("id,name").eq("is_test", true).order("name");
    if (res.error) throw new Error("Could not load Test practices. Sign in again or retry.");
    return res.data as { id: string; name: string }[];
  }, []);
  const [orgId, setOrgId] = useState("");
  const [payerId, setPayerId] = useState("");
  const [filing, setFiling] = useState("");
  const [appeal, setAppeal] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const payers = useAsync(async () => {
    if (!orgId) return [] as { id: string; name: string }[];
    if (await rpc<boolean>("changes_0186_enabled", { p_org: orgId }) !== true) throw new Error("Not enabled for this practice.");
    const res = await supabase.from("payers").select("id,name").eq("org_id", orgId).order("name");
    if (res.error) throw new Error("Could not load this practice's payers. Sign in again or retry.");
    return res.data as { id: string; name: string }[];
  }, [orgId]);
  const settings = useAsync(async () => {
    if (!payerId) return { filing: "", appeal: "" };
    const keys = [`hygiene.filing_limit_days.payer.${payerId}`, `appeals.deadline_days.payer.${payerId}`];
    const res = await supabase.from("engine_settings").select("key,value").in("key", keys);
    if (res.error) throw res.error;
    return { filing: String(res.data?.find(r => r.key === keys[0])?.value ?? ""), appeal: String(res.data?.find(r => r.key === keys[1])?.value ?? "") };
  }, [payerId]);
  useEffect(() => { setFiling(settings.data?.filing ?? ""); setAppeal(settings.data?.appeal ?? ""); }, [settings.data]);
  const save = async () => {
    setMsg(null);
    try {
      const parse = (v: string) => { if (!v.trim()) return null; if (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > 3660) throw new Error("Deadline days must be 1–3660 or Unknown."); return Number(v); };
      const args = { p_payer: payerId, p_filing_days: parse(filing), p_appeal_days: parse(appeal) };
      if (!payerId || settings.loading || settings.error) throw new Error("Select a payer and wait for its saved deadlines.");
      setBusy(true);
      await rpc("admin_set_payer_deadlines_0186", args, { authenticatorOnly: true });
      await settings.reload(true);
      setMsg({ kind: "success", text: "Payer deadlines saved and recorded in the activity log." });
    } catch (e) { setMsg({ kind: "error", text: errorText(e) }); }
    finally { setBusy(false); }
  };
  return <Card title="Payer deadlines — Test practices">
    {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Practice"><Loadable state={practices}>{rows => <Select aria-label="Practice" placeholder={rows.length ? "Choose practice" : "No Test practices available"} disabled={!rows.length} value={orgId} onChange={e => { setOrgId(e.target.value); setPayerId(""); setMsg(null); }} options={rows.map(r => [r.id, r.name] as [string,string])} />}</Loadable>{practices.error && <Button aria-label="Retry practices" variant="ghost" onClick={() => practices.reload()}>Retry practices</Button>}</Field>
      <Field label="Payer"><Loadable state={payers}>{rows => <Select aria-label="Payer" placeholder={!orgId ? "Choose a practice first" : rows.length ? "Choose payer" : "No payers for this practice"} disabled={!orgId || !rows.length} value={payerId} onChange={e => { setPayerId(e.target.value); setMsg(null); }} options={rows.map(r => [r.id, r.name.toUpperCase()] as [string,string])} />}</Loadable>{payers.error && <Button aria-label="Retry payers" variant="ghost" onClick={() => payers.reload()}>Retry payers</Button>}</Field>
      <Field label="Filing deadline (days)"><Input type="number" min={1} max={3660} placeholder="Unknown" value={filing} disabled={!payerId || settings.loading} onChange={e => setFiling(e.target.value)} /><Button variant="ghost" onClick={() => setFiling("")}>Unknown</Button></Field>
      <Field label="Appeal deadline (days)"><Input type="number" min={1} max={3660} placeholder="Unknown" value={appeal} disabled={!payerId || settings.loading} onChange={e => setAppeal(e.target.value)} /><Button variant="ghost" onClick={() => setAppeal("")}>Unknown</Button></Field>
    </div>
    {settings.error && <Alert kind="error">Could not read saved payer deadlines. Reload before saving.</Alert>}
    <Button className="mt-4" onClick={save} loading={busy} disabled={!payerId || settings.loading || !!settings.error}>Save payer deadlines</Button>
  </Card>;
}
