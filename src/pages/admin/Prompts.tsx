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

type Regression={prompt_version_id:string;status:string;em_correct:number;em_total:number;procedure_correct:number;procedure_total:number;failed_cases:number;created_at:string};
type Learning={version:number;finding_type:string;decisions:number;agreement_pct:number;rejection_reasons:{category:string;count:number}[]};
/** Current prompt per task; an edit creates a new version; agreement rate per version (PRD 9.7, 12.3). */
export default function Prompts() {
  const pv = useAsync(async () => {
    const { data, error } = await supabase.from("prompt_versions").select("*").order("task").order("version", { ascending: false });
    if (error) throw error;
    return data as Pv[];
  }, []);
  const stats = useAsync(() => rpc<Stats>("qa_agreement_stats"), []);
  const learning=useAsync(()=>rpc<Learning[]>("qa_prompt_learning"),[]);
  const regressions=useAsync(async()=>{const r=await supabase.from("prompt_regressions").select("*").order("created_at",{ascending:false});if(r.error)throw r.error;return r.data as Regression[];},[]);
  const [edit, setEdit] = useState<{ task: string; body: string; model: string; activate: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    if(!edit)return;
    try { await rpc("admin_create_prompt_version", { p_task: edit.task, p_body: edit.body, p_model: edit.model, p_activate: edit.task==="chart_review"?false:edit.activate }); setEdit(null); pv.reload(true); }
    catch (e) { setErr(errorText(e)); }
  };
  const activate = async (id: string) => { try{await rpc("admin_activate_prompt", { p_id: id }); pv.reload(true);}catch(e){setErr(errorText(e));} };
  const agree = (id: string) => stats.data?.by_prompt.find((s) => s.prompt_version_id === id);
  return (
    <div>
      <PageHeader title="Prompt versions" subtitle="Rerun the evaluation set on every prompt or model change (PRD 16.3)" />
      {err&&<Alert kind="error">{err}</Alert>}
      <Loadable state={pv}>{(rows) => (
        <div className="space-y-6">
          {["chart_review", "narrative"].map((task) => (
            <Card key={task} title={task === "chart_review" ? "Chart review" : "Report narrative"}
              actions={<Button variant="secondary" onClick={() => { const cur = rows.find((r) => r.task === task && r.is_active); setEdit({ task, body: cur?.body ?? "", model: cur?.model ?? "", activate: task!=="chart_review" }); }}>New version</Button>}>
              <Table rows={rows.filter((r) => r.task === task)} rowKey={(r) => r.id} columns={[
                { key: "version", header: "Version", render: (r) => <>v{r.version} {r.is_active && <Badge tone="green">Active</Badge>}</> },
                { key: "model", header: "Model" }, { key: "created_at", header: "Created", render: (r) => dateTime(r.created_at) },
                ...(task === "chart_review" ? [{ key: "agree", header: "Coder agreement", render: (r: Pv) => { const a = agree(r.id); return a ? <>{pct(a.agreement_pct)} over {a.encounters} encounters {a.flagged && <Badge tone="red">Below 90% - revise</Badge>}</> : "-"; } },
                  {key:"regression",header:"Regression certification",render:(r:Pv)=>{const v=regressions.data?.find(x=>x.prompt_version_id===r.id);return v?<span>{v.status} · E/M {v.em_correct}/{v.em_total} · Procedures {v.procedure_correct}/{v.procedure_total}</span>:<Badge tone="amber">Not evaluated · promotion blocked</Badge>;}}] : []),
                { key: "a", header: "", render: (r) => !r.is_active && <Button disabled={r.task==="chart_review"&&!regressions.data?.some(x=>x.prompt_version_id===r.id&&x.status==="complete"&&x.em_total>0&&x.procedure_total>0&&x.failed_cases===0&&100*x.em_correct/x.em_total>=90&&100*x.procedure_correct/x.procedure_total>=95)} hint="Pass the prompt check first (E/M 90%, procedures 95%)" variant="ghost" className="!py-1" onClick={() => activate(r.id)}>Make active</Button> }]} />
            </Card>
          ))}
        </div>
      )}</Loadable>
      <Loadable state={learning}>{rows=><section className="mt-6 space-y-3"><h2 className="font-semibold">Prompt and finding-type agreement</h2>{rows.map((r,i)=><article key={i} className="border-b border-border py-3"><strong>v{r.version} · {r.finding_type}</strong><p>{r.agreement_pct}% · {r.decisions} first decisions</p>{r.rejection_reasons.map(x=><p key={x.category}>{x.category.replaceAll('_',' ')} · {x.count} rejections</p>)}</article>)}{!rows.length&&<p>No attributed coder decisions yet.</p>}</section>}</Loadable>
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
          {edit.task!=="chart_review"&&<Checkbox label="Make this the active version" checked={edit.activate} onChange={(e) => setEdit({ ...edit, activate: e.target.checked })} />}
          {edit.task==="chart_review"&&<Alert kind="info">Created inactive. A trusted regression evaluation must meet E/M 90% and procedures 95% before promotion.</Alert>}</div>}
      </Modal>
    </div>
  );
}
