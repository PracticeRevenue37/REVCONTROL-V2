import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateTime } from "@/lib/format";
import { configuredRetentionDays, RETENTION_DAYS } from "@/lib/retention";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Input,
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
  const [tab, setTab] = useState<"settings" | "fixes" | "rules" | "rates">("settings");
  return (
    <div>
      <PageHeader
        title="Engine settings"
        subtitle="Changes apply to the next audit run and are written to the audit log"
      />
      <RetentionSetting />
      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          ["settings", "Thresholds"],
          ["fixes", "Fix templates"],
          ["rules", "Specialty rules"],
          ["rates", "Win rates"],
        ]}
      />
      {tab === "settings" && <Settings />}
      {tab === "fixes" && <Fixes />}
      {tab === "rules" && <Rules />}
      {tab === "rates" && <WinRates />}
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

function RetentionSetting() {
  const state = useAsync(async () => {
    const { data, error } = await supabase
      .from("engine_settings")
      .select("value")
      .eq("key", "retention.days_after_release")
      .maybeSingle();
    if (error) throw error;
    return configuredRetentionDays(data?.value);
  }, []);
  const [days, setDays] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const save = async () => {
    setMessage(
      "The 90-day policy needs approved SQL and a reviewed dry-run before it can be saved.",
    );
  };
  return (
    <Card title="Data retention">
      <div className="flex flex-wrap items-end gap-3">
        <label>
          Days after report release
          <Input
            type="number"
            min={1}
            max={3650}
            value={days ?? String(state.data ?? RETENTION_DAYS)}
            disabled
            onChange={(e) => setDays(e.target.value)}
          />
        </label>
        <Button onClick={save}>Review retention period</Button>
      </div>
      <p className="text-sm">
        Approved policy: {RETENTION_DAYS} days. Current configuration:{" "}
        {state.data == null ? "unavailable" : `${state.data} days`}. Automatic deletion is paused in
        this preview to protect financial history.
      </p>
      {message && <Alert kind="info">{message}</Alert>}
    </Card>
  );
}

function Settings() {
  const s = useAsync(async () => {
    const { data, error } = await supabase.from("engine_settings").select("*").order("key");
    if (error) throw error;
    return data as Setting[];
  }, []);
  const [vals, setVals] = useState<Record<string, string>>({});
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
      await rpc("admin_set_setting", { p_key: k, p_value: v });
      setMsg({ kind: "success", text: `${k} saved.` });
      s.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };
  return (
    <Card>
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
                render: (r) => (
                  <Input
                    className="max-w-[240px] font-mono"
                    value={vals[r.key] ?? JSON.stringify(r.value)}
                    onChange={(e) => setVals({ ...vals, [r.key]: e.target.value })}
                  />
                ),
              },
              { key: "updated_at", header: "Updated", render: (r) => dateTime(r.updated_at) },
              {
                key: "s",
                header: "",
                render: (r) =>
                  vals[r.key] !== undefined && (
                    <Button className="!py-1" onClick={() => save(r.key)}>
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
