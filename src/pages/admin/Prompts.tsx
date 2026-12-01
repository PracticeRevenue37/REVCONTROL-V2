import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { QA_EMPTY_AGREEMENT_STATS, loadQaRpc } from "@/lib/qa-read";
import { useAsync } from "@/lib/hooks";
import { dateTime, pct } from "@/lib/format";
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
  Table,
  Textarea,
} from "@/components/ui";
import { PlugZap } from "lucide-react";
import { Select } from "@/components/ui/Field";
import {
  modelLifecycles,
  newPromptModels,
  promptModelSource,
  validateNewPrompt,
} from "@/lib/prompt-models";

type Pv = {
  id: string;
  task: string;
  version: number;
  body: string;
  model: string;
  is_active: boolean;
  created_at: string;
};
type Stats = {
  by_prompt: {
    prompt_version_id: string;
    version: number;
    encounters: number;
    decisions: number;
    agreement_pct: number | null;
    flagged: boolean;
  }[];
  by_category: { category: string; decisions: number; agreement_pct: number | null }[];
  by_coder: {
    coder: string;
    decisions: number;
    agreement_pct: number | null;
    avg_minutes_per_encounter: number | null;
  }[];
};

type Regression = {
  prompt_version_id: string;
  status: string;
  em_correct: number;
  em_total: number;
  procedure_correct: number;
  procedure_total: number;
  failed_cases: number;
  created_at: string;
};
type Learning = {
  version: number;
  finding_type: string;
  decisions: number;
  agreement_pct: number;
  rejection_reasons: { category: string; count: number }[];
};
/** Current prompt per task; an edit creates a new version; agreement rate per version (PRD 9.7, 12.3). */
export default function Prompts() {
  const pv = useAsync(async () => {
    const { data, error } = await supabase
      .from("prompt_versions")
      .select("*")
      .order("task")
      .order("version", { ascending: false });
    if (error) throw error;
    return data as Pv[];
  }, []);
  const stats = useAsync(() => loadQaRpc<Stats>("qa_agreement_stats", QA_EMPTY_AGREEMENT_STATS), []);
  const summaryTests = useAsync(async () => {
    const r = await supabase
      .from("summary_prompt_tests")
      .select("prompt_version_id,working_key,checked_cases,failed_cases,created_at")
      .order("created_at", { ascending: false });
    if (r.error) {
      // Table is optional until the summary-prompt test migration is installed.
      if (r.error.code === "42P01" || r.error.code === "PGRST205" || r.status === 404) return [];
      throw r.error;
    }
    return r.data as {
      prompt_version_id: string;
      working_key: boolean;
      checked_cases: number;
      failed_cases: number;
    }[];
  }, []);
  const retirements = useAsync(async () => {
    const r = await supabase
      .from("engine_settings")
      .select("value")
      .eq("key", "ai.model_retirements")
      .maybeSingle();
    if (r.error) throw r.error;
    return (r.data?.value ?? {}) as Record<string, string>;
  }, []);
  const learning = useAsync(() => loadQaRpc<Learning[]>("qa_prompt_learning", []), []);
  const regressions = useAsync(async () => {
    const r = await supabase
      .from("prompt_regressions")
      .select("*")
      .order("created_at", { ascending: false });
    if (r.error) throw r.error;
    return r.data as Regression[];
  }, []);
  const [edit, setEdit] = useState<{
    task: string;
    body: string;
    model: string;
    activate: boolean;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const connectionFlag = useAsync(async () => {
    const { data, error } = await supabase.rpc("feature_enabled", { p_flag: "ai_connection_test" });
    return !error && data === true;
  }, []);
  const [testOpen, setTestOpen] = useState(false),
    [code, setCode] = useState(""),
    [testing, setTesting] = useState(false);
  const [connection, setConnection] = useState<{
    ok: boolean;
    message: string;
    summary?: { ok: boolean; message: string } | null;
  } | null>(null);
  const testConnection = async () => {
    if (!/^\d{6}$/.test(code) || testing) return;
    setTesting(true);
    setConnection(null);
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Sign in again before testing the connection.");
      const result = await fetch("/api/public/admin-control", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${data.session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "ai_test", code }),
      });
      const answer = (await result.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        summary?: { ok: boolean; message: string } | null;
      };
      if (!result.ok)
        throw new Error(answer.error ?? "Connection test unavailable. Please try again.");
      setConnection({
        ok: answer.ok === true,
        message: answer.message ?? "Connection test unavailable.",
        summary: answer.summary ?? null,
      });
      setTestOpen(false);
    } catch (e) {
      setConnection({ ok: false, message: errorText(e) });
    } finally {
      setTesting(false);
      setCode("");
    }
  };
  const save = async () => {
    if (!edit) return;
    try {
      if (!validateNewPrompt(edit.model, edit.activate))
        throw new Error("Choose a supported model for an inactive version.");
      // Creation stays closed until the reviewed server guard is installed.
      throw new Error(
        "Version creation is paused until the admin two-step safeguards are approved and installed. Existing v2 can be tested without creating another version.",
      );
    } catch (e) {
      setErr(errorText(e));
    }
  };
  const activate = async (id: string) => {
    try {
      await rpc("admin_activate_prompt", { p_id: id });
      pv.reload(true);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  const agree = (id: string) => stats.data?.by_prompt.find((s) => s.prompt_version_id === id);
  return (
    <div>
      <PageHeader title="Prompt versions" subtitle="Execution uses each active prompt's model" />
      {connectionFlag.data === true && (
        <div className="mb-5">
          <Button
            variant="secondary"
            onClick={() => {
              setConnection(null);
              setCode("");
              setTestOpen(true);
            }}
          >
            <PlugZap size={16} aria-hidden="true" />
            Test connection
          </Button>
        </div>
      )}
      {connection && (
        <div role="status" className="mb-5">
          <Alert kind={connection.ok ? "info" : "error"}>{connection.message}</Alert>
          {connection.summary && (
            <div className="mt-2">
              <Alert kind={connection.summary.ok ? "info" : "error"}>
                {connection.summary.message}
              </Alert>
            </div>
          )}
        </div>
      )}
      {err && <Alert kind="error">{err}</Alert>}
      {Object.keys(modelLifecycles)
        .filter((model) => pv.data?.some((p) => p.model === model))
        .map((model) => (
          <Alert key={model} kind="info">
            {model}:{" "}
            {model === "claude-sonnet-4-5"
              ? "retires 30 November 2026"
              : "not before 28 September 2027; exact retirement unannounced"}
            .{" "}
            <a href={promptModelSource} target="_blank" rel="noreferrer" className="underline">
              Anthropic source
            </a>
          </Alert>
        ))}
      {pv.data
        ?.filter((p) => p.is_active && !modelLifecycles[p.model] && !retirements.data?.[p.model])
        .map((p) => (
          <Alert key={p.id} kind="error">
            {p.model} ({p.task === "narrative" ? "report summary" : "chart review"}): retirement
            date unknown. Confirm the date before relying on retirement alerts.
          </Alert>
        ))}
      <Loadable state={pv}>
        {(rows) => (
          <div className="space-y-6">
            {["chart_review", "narrative"].map((task) => (
              <Card
                key={task}
                title={task === "chart_review" ? "Chart review" : "Report narrative"}
                actions={
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const cur = rows.find((r) => r.task === task && r.is_active);
                      setEdit({
                        task,
                        body: cur?.body ?? "",
                        model: newPromptModels[0] ?? "",
                        activate: false,
                      });
                    }}
                  >
                    New version
                  </Button>
                }
              >
                <Table
                  rows={rows.filter((r) => r.task === task)}
                  rowKey={(r) => r.id}
                  columns={[
                    {
                      key: "version",
                      header: "Version",
                      render: (r) => (
                        <>
                          v{r.version} {r.is_active && <Badge tone="green">Active</Badge>}
                        </>
                      ),
                    },
                    { key: "model", header: "Model" },
                    { key: "created_at", header: "Created", render: (r) => dateTime(r.created_at) },
                    ...(task === "chart_review"
                      ? [
                          {
                            key: "agree",
                            header: "Coder agreement",
                            render: (r: Pv) => {
                              const a = agree(r.id);
                              return a ? (
                                <>
                                  {pct(a.agreement_pct)} over {a.encounters} encounters{" "}
                                  {a.flagged && <Badge tone="red">Below 90% - revise</Badge>}
                                </>
                              ) : (
                                "-"
                              );
                            },
                          },
                          {
                            key: "regression",
                            header: "Regression certification",
                            render: (r: Pv) => {
                              const v = regressions.data?.find((x) => x.prompt_version_id === r.id);
                              return v ? (
                                <span>
                                  {v.status} · E/M {v.em_correct}/{v.em_total} · Procedures{" "}
                                  {v.procedure_correct}/{v.procedure_total}
                                </span>
                              ) : (
                                <Badge tone="amber">Not evaluated · promotion blocked</Badge>
                              );
                            },
                          },
                        ]
                      : []),
                    {
                      key: "a",
                      header: "",
                      render: (r) =>
                        !r.is_active && (
                          <Button
                            disabled={
                              r.task === "narrative"
                                ? !summaryTests.data?.some(
                                    (x) =>
                                      x.prompt_version_id === r.id &&
                                      x.working_key &&
                                      x.checked_cases > 0 &&
                                      x.failed_cases === 0,
                                  )
                                : !regressions.data?.some(
                                    (x) =>
                                      x.prompt_version_id === r.id &&
                                      x.status === "complete" &&
                                      x.em_total > 0 &&
                                      x.procedure_total > 0 &&
                                      x.failed_cases === 0 &&
                                      (100 * x.em_correct) / x.em_total >= 90 &&
                                      (100 * x.procedure_correct) / x.procedure_total >= 95,
                                  )
                            }
                            hint={
                              r.task === "narrative"
                                ? "A trusted passing summary test with a working key is required"
                                : "Pass the prompt check first (E/M 90%, procedures 95%)"
                            }
                            variant="ghost"
                            className="!py-1"
                            onClick={() => activate(r.id)}
                          >
                            Make active
                          </Button>
                        ),
                    },
                  ]}
                />
              </Card>
            ))}
          </div>
        )}
      </Loadable>
      <Loadable state={learning}>
        {(rows) => (
          <section className="mt-6 space-y-3">
            <h2 className="font-semibold">Prompt and finding-type agreement</h2>
            {rows.map((r, i) => (
              <article key={i} className="border-b border-border py-3">
                <strong>
                  v{r.version} · {r.finding_type}
                </strong>
                <p>
                  {r.agreement_pct}% · {r.decisions} first decisions
                </p>
                {r.rejection_reasons.map((x) => (
                  <p key={x.category}>
                    {x.category.replaceAll("_", " ")} · {x.count} rejections
                  </p>
                ))}
              </article>
            ))}
            {!rows.length && <p>No attributed coder decisions yet.</p>}
          </section>
        )}
      </Loadable>
      <Loadable state={stats}>
        {(s) => (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card title="Agreement by finding category">
              <Table
                rows={s.by_category}
                rowKey={(r) => r.category}
                empty="No coder decisions yet."
                columns={[
                  { key: "category", header: "Category" },
                  { key: "decisions", header: "Decisions" },
                  {
                    key: "agreement_pct",
                    header: "Agreement",
                    render: (r) => pct(r.agreement_pct),
                  },
                ]}
              />
            </Card>
            <Card title="Agreement by coder">
              <Table
                rows={s.by_coder}
                rowKey={(r) => r.coder}
                empty="No coder decisions yet."
                columns={[
                  { key: "coder", header: "Coder" },
                  { key: "decisions", header: "Decisions" },
                  {
                    key: "agreement_pct",
                    header: "Agreement",
                    render: (r) => pct(r.agreement_pct),
                  },
                  {
                    key: "avg",
                    header: "Min / encounter",
                    render: (r) => r.avg_minutes_per_encounter ?? "-",
                  },
                ]}
              />
            </Card>
          </div>
        )}
      </Loadable>
      <Modal
        wide
        open={!!edit}
        onClose={() => setEdit(null)}
        title={`New ${edit?.task} prompt version`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button onClick={save}>Create version</Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-3">
            {err && <Alert kind="error">{err}</Alert>}
            <Field label="Claude model">
              <Select
                options={newPromptModels}
                value={edit.model}
                onChange={(e) => setEdit({ ...edit, model: e.target.value })}
              />
            </Field>
            <Field label="Prompt">
              <Textarea
                rows={16}
                className="font-mono text-xs"
                value={edit.body}
                onChange={(e) => setEdit({ ...edit, body: e.target.value })}
              />
            </Field>
            <Alert kind="info">
              Created inactive. A trusted passing test with a working key is required before
              promotion.
            </Alert>
          </div>
        )}
      </Modal>
      <Modal
        open={testOpen}
        onClose={() => {
          if (!testing) {
            setTestOpen(false);
            setCode("");
          }
        }}
        title="Test Claude connection"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={testing}
              onClick={() => {
                setTestOpen(false);
                setCode("");
              }}
            >
              Cancel
            </Button>
            <Button
              loading={testing}
              disabled={code.length !== 6}
              hint="Enter your current 6-digit authenticator code"
              onClick={testConnection}
            >
              Verify & test
            </Button>
          </>
        }
      >
        <Field label="Authenticator code">
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
      </Modal>
    </div>
  );
}
