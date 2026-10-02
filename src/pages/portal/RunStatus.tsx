import { Link, useParams } from "@/lib/router-compat";
import { CheckCircle2, Clock, Loader2, MinusCircle, XCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAsync, useInterval } from "@/lib/hooks";
import { ENGINE_LABEL, RUN_STATUS_LABEL, usd } from "@/lib/format";
import type { AuditRun } from "@/types";
import { Alert, Card, LinkButton, Loadable, PageHeader } from "@/components/ui";

type Job = { engine: string; status: string; started_at: string | null; finished_at: string | null; error: string | null };

/** One row per engine with status and a spinner; estimated time remaining (PRD 12.2). */
export default function RunStatus() {
  const { runId } = useParams();
  const state = useAsync(async () => {
    const [r, j, f] = await Promise.all([
      supabase.from("audit_runs").select("*").eq("id", runId!).single(),
      supabase.from("engine_jobs").select("engine,status,started_at,finished_at,error").eq("run_id", runId!).order("engine"),
      supabase.from("findings").select("engine,dollar_impact,direction").eq("run_id", runId!),
    ]).then(([r, j, f]) => [r, j, f] as const);
    if (r.error) throw r.error;
    return { run: r.data as AuditRun, jobs: (j.data ?? []) as Job[], findings: ((f as { data: unknown }).data ?? []) as { engine: string; dollar_impact: number | null; direction: string | null }[] };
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
      <Loadable state={state}>{({ run, jobs, findings }) => (
        <div className="space-y-6">
          <OpportunityCard jobs={jobs} findings={findings} />
          {run.status === "complete" && <Alert kind="success" title="Your report is ready"><LinkButton to={`/app/audits/${run.id}/report`} className="mt-2">Open my report</LinkButton></Alert>}
          {(run.status === "qa_pending" || run.status === "failed") && (
            <Alert kind="info" title="We're finishing your report">Our team is doing a final check. We'll email you as soon as it is ready - usually within one business day.</Alert>
          )}
          {busy && <p className="text-sm text-slate-500">About {eta} seconds remaining. You can leave this page; we'll email you when it's ready.</p>}
          <Card title="Checks">
            <ul className="divide-y divide-slate-100">
              {jobs.map((j) => (
                <li key={j.engine} className="flex min-h-11 items-center justify-between gap-3 py-2 text-base sm:text-sm">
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

const TOTAL_CHECKS = 12;
function OpportunityCard({ jobs, findings }: { jobs: Job[]; findings: { engine: string; dollar_impact: number | null; direction: string | null }[] }) {
  const doneSet = new Set(jobs.filter((j) => j.status === "done" || j.status === "skipped").map((j) => j.engine));
  const found = findings.filter((f) => doneSet.has(f.engine) && f.direction !== "info").reduce((s, f) => s + Math.max(0, Number(f.dollar_impact) || 0), 0);
  const total = Math.max(TOTAL_CHECKS, jobs.length);
  const done = doneSet.size;
  const r = 34, c = 2 * Math.PI * r, pct = Math.min(1, done / total);
  return (
    <div className="flex flex-col gap-5 rounded-xl bg-brand-800 p-6 text-white sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="text-sm font-medium text-brand-100">Revenue opportunity found so far</div>
        <div className="tabular font-serif text-4xl font-bold sm:text-5xl" aria-live="polite">{usd(found)}</div>
        <div className="mt-1 text-sm text-brand-100">Adds up as each check finishes. Estimates only.</div>
      </div>
      <div className="flex items-center gap-3">
        <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${done} of ${total} checks done`}>
          <circle cx="42" cy="42" r={r} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="8" />
          <circle cx="42" cy="42" r={r} fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 42 42)" className="transition-all duration-700" />
          <text x="42" y="47" textAnchor="middle" fill="currentColor" fontSize="16" fontWeight="600">{done}/{total}</text>
        </svg>
        <span className="text-sm text-brand-100">checks done</span>
      </div>
    </div>
  );
}
