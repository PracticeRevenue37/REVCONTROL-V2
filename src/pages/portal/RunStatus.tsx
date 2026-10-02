import { Link, useParams } from "@/lib/router-compat";
import { CheckCircle2, Clock, Loader2, MinusCircle, XCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAsync, useInterval } from "@/lib/hooks";
import { ENGINE_LABEL, RUN_STATUS_LABEL } from "@/lib/format";
import type { AuditRun } from "@/types";
import { Alert, Card, LinkButton, Loadable, PageHeader } from "@/components/ui";

type Job = { engine: string; status: string; started_at: string | null; finished_at: string | null; error: string | null };

/** One row per engine with status and a spinner; estimated time remaining (PRD 12.2). */
export default function RunStatus() {
  const { runId } = useParams();
  const state = useAsync(async () => {
    const [r, j] = await Promise.all([
      supabase.from("audit_runs").select("*").eq("id", runId!).single(),
      supabase.from("engine_jobs").select("engine,status,started_at,finished_at,error").eq("run_id", runId!).order("engine"),
    ]);
    if (r.error) throw r.error;
    return { run: r.data as AuditRun, jobs: (j.data ?? []) as Job[] };
  }, [runId]);
  const run = state.data?.run;
  const busy = !!run && ["queued", "running", "scoring"].includes(run.status);
  useInterval(() => state.reload(true), 2000, busy);

  const jobs = state.data?.jobs ?? [];
  const finished = jobs.filter((j) => j.finished_at && j.started_at);
  const avg = finished.length ? finished.reduce((s, j) => s + (Date.parse(j.finished_at!) - Date.parse(j.started_at!)), 0) / finished.length : 3000;
  const left = jobs.filter((j) => ["queued", "running"].includes(j.status)).length;
  const eta = Math.max(5, Math.round((left * avg) / 3 / 1000) + 5);

  return (
    <div>
      <PageHeader title="Your audit is running" subtitle={run ? RUN_STATUS_LABEL[run.status] : undefined} />
      <Loadable state={state}>{({ run, jobs }) => (
        <div className="space-y-6">
          {run.status === "complete" && <Alert kind="success" title="Your report is ready"><LinkButton to={`/app/audits/${run.id}/report`} className="mt-2">Open my report</LinkButton></Alert>}
          {(run.status === "qa_pending" || run.status === "failed") && (
            <Alert kind="info" title="We're finishing your report">Our team is doing a final check. We'll email you as soon as it is ready - usually within one business day.</Alert>
          )}
          {busy && <p className="text-sm text-slate-500">About {eta} seconds remaining. You can leave this page; we'll email you when it's ready.</p>}
          <Card title="Checks">
            <ul className="divide-y divide-slate-100">
              {jobs.map((j) => (
                <li key={j.engine} className="flex items-center justify-between py-2 text-sm">
                  <span>{ENGINE_LABEL[j.engine] ?? j.engine}</span>
                  <span className="flex items-center gap-2 text-slate-500">
                    {j.status === "done" && <><CheckCircle2 className="h-4 w-4 text-emerald-600" />Done</>}
                    {j.status === "running" && <><Loader2 className="h-4 w-4 animate-spin text-brand-700" />Running</>}
                    {j.status === "queued" && <><Clock className="h-4 w-4" />Waiting</>}
                    {j.status === "skipped" && <><MinusCircle className="h-4 w-4" />Not enough data</>}
                    {j.status === "failed" && <><XCircle className="h-4 w-4 text-amber-600" />Finishing</>}
                  </span>
                </li>
              ))}
              {jobs.length === 0 && <li className="py-2 text-sm text-slate-500">This audit has no engine checks (documentation audit). <Link to={`/app/audits/${run.id}/sample`}>Open the sample</Link></li>}
            </ul>
          </Card>
        </div>
      )}</Loadable>
    </div>
  );
}
