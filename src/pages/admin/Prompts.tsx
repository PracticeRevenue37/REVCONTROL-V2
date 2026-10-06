import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateTime, pct } from "@/lib/format";
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Loadable, Modal, PageHeader, Table, Textarea } from "@/components/ui";

type Pv = { id: string; task: string; version: number; body: string; model: string; is_active: boolean; created_at: string };
type Stats = { by_prompt: { prompt_version_id: string; version: number; encounters: number; decisions: number; agreement_pct: number | null; flagged: boolean }[];
  by_category: { category: string; decisions: number; agreement_pct: number | null }[];
  by_coder: { coder: string; decisions: number; agreement_pct: number | null; avg_minutes_per_encounter: number | null }[] };

/** PRD 16.3 targets for AI chart review agreement with coders. */
const TARGETS = { em_level: 90, procedure: 95 } as const;
type Eval = Record<string, { em_level: { decisions: number; accepted: number }; procedure: { decisions: number; accepted: number } }>;

/** Agreement per prompt version, split into E/M level and procedure findings, from existing first-review QA decisions. */
async function loadEval(): Promise<Eval> {
  const [ai, fs, qa] = await Promise.all([
    supabase.from("ai_reviews").select("id,prompt_version_id").limit(10000),
    supabase.from("findings").select("id,category,evidence").eq("engine", "chart_review").in("category", ["em_level", "procedure"]).limit(10000),
    supabase.from("qa_reviews").select("finding_id,decision,is_second_review").eq("is_second_review", false).limit(20000),
  ]);
  for (const r of [ai, fs, qa]) if (r.error) throw r.error;
  const pvOf = new Map((ai.data ?? []).map((a: { id: string; prompt_version_id: string | null }) => [a.id, a.prompt_version_id]));
  const dec = new Map((qa.data ?? []).map((q: { finding_id: string; decision: string }) => [q.finding_id, q.decision]));
  const out: Eval = {};
  for (const f of (fs.data ?? []) as { id: string; category: "em_level" | "procedure"; evidence: { ai_review_id?: string } | null }[]) {
    const pv = pvOf.get(f.evidence?.ai_review_id ?? ""); const d = dec.get(f.id);
    if (!pv || !d) continue;
    const e = (out[pv] ??= { em_level: { decisions: 0, accepted: 0 }, procedure: { decisions: 0, accepted: 0 } });
    e[f.category].decisions++; if (d === "accept") e[f.category].accepted++;
  }
  return out;
}
function EvalCell({ c, target }: { c?: { decisions: number; accepted: number }; target: number }) {
  if (!c || !c.decisions) return <span className="text-xs text-slate-500">No coder decisions yet</span>;
  const pctv = Math.round((1000 * c.accepted) / c.decisions) / 10;
  return <>{pctv}% <span className="text-xs text-slate-500">({c.accepted}/{c.decisions})</span> {pctv >= target ? <Badge tone="green">Pass</Badge> : <Badge tone="red">Fail</Badge>}</>;
}

/** Current prompt per task; an edit creates a new version; agreement rate per version (PRD 9.7, 12.3). */
export default function Prompts() {
  const pv = useAsync(async () => {
    const { data, error } = await supabase.from("prompt_versions").select("*").order("task").order("version", { ascending: false });
    if (error) throw error;
    return data as Pv[];
  }, []);
  const stats = useAsync(() => rpc<Stats>("qa_agreement_stats"), []);
  const ev = useAsync(loadEval, []);
  const [edit, setEdit] = useState<{ task: string; body: string; model: string; activate: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    try { await rpc("admin_create_prompt_version", { p_task: edit!.task, p_body: edit!.body, p_model: edit!.model, p_activate: edit!.activate }); setEdit(null); pv.reload(true); }
    catch (e) { setErr(errorText(e)); }
  };
  const activate = async (id: string) => { await rpc("admin_activate_prompt", { p_id: id }); pv.reload(true); };
  const agree = (id: string) => stats.data?.by_prompt.find((s) => s.prompt_version_id === id);
  return (
    <div>
      <PageHeader title="Prompt versions" subtitle="Rerun the evaluation set on every prompt or model change (PRD 16.3)" />
      <Loadable state={pv}>{(rows) => (
        <div className="space-y-6">
          {["chart_review", "narrative"].map((task) => (
            <Card key={task} title={task === "chart_review" ? "Chart review" : "Report narrative"}
              actions={<Button variant="secondary" onClick={() => { const cur = rows.find((r) => r.task === task && r.is_active); setEdit({ task, body: cur?.body ?? "", model: cur?.model ?? "", activate: true }); }}>New version</Button>}>
              <Table rows={rows.filter((r) => r.task === task)} rowKey={(r) => r.id} columns={[
                { key: "version", header: "Version", render: (r) => <>v{r.version} {r.is_active && <Badge tone="green">Active</Badge>}</> },
                { key: "model", header: "Model" }, { key: "created_at", header: "Created", render: (r) => dateTime(r.created_at) },
                ...(task === "chart_review" ? [{ key: "agree", header: "Coder agreement", render: (r: Pv) => { const a = agree(r.id); return a ? <>{pct(a.agreement_pct)} over {a.encounters} encounters {a.flagged && <Badge tone="red">Below 90% - revise</Badge>}</> : "-"; } },
                  { key: "em", header: `E/M level (target ${TARGETS.em_level}%+)`, render: (r: Pv) => <EvalCell c={ev.data?.[r.id]?.em_level} target={TARGETS.em_level} /> },
                  { key: "proc", header: `Procedure codes (target ${TARGETS.procedure}%+)`, render: (r: Pv) => <EvalCell c={ev.data?.[r.id]?.procedure} target={TARGETS.procedure} /> }] : []),
                { key: "a", header: "", render: (r) => !r.is_active && <Button variant="ghost" className="!py-1" onClick={() => activate(r.id)}>Make active</Button> }]} />
            </Card>
          ))}
        </div>
      )}</Loadable>
      <Loadable state={stats}>{(s) => (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card title="Agreement by finding category"><Table rows={s.by_category} rowKey={(r) => r.category} columns={[{ key: "category", header: "Category" },
            { key: "decisions", header: "Decisions" }, { key: "agreement_pct", header: "Agreement", render: (r) => pct(r.agreement_pct) }]} /></Card>
          <Card title="Agreement by coder"><Table rows={s.by_coder} rowKey={(r) => r.coder} columns={[{ key: "coder", header: "Coder" },
            { key: "decisions", header: "Decisions" }, { key: "agreement_pct", header: "Agreement", render: (r) => pct(r.agreement_pct) },
            { key: "avg", header: "Min / encounter", render: (r) => r.avg_minutes_per_encounter ?? "-" }]} /></Card>
        </div>
      )}</Loadable>
      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={`New ${edit?.task} prompt version`}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={save}>Create version</Button></>}>
        {edit && <div className="space-y-3">{err && <Alert kind="error">{err}</Alert>}
          <Field label="Model id" hint="Confirm current model ids in the Anthropic console"><Input value={edit.model} onChange={(e) => setEdit({ ...edit, model: e.target.value })} /></Field>
          <Field label="Prompt"><Textarea rows={16} className="font-mono text-xs" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></Field>
          <Checkbox label="Make this the active version" checked={edit.activate} onChange={(e) => setEdit({ ...edit, activate: e.target.checked })} /></div>}
      </Modal>
    </div>
  );
}
