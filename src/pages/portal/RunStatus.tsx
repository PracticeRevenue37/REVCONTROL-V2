import { useState } from "react";
import { Link, useParams } from "@/lib/router-compat";
import { CheckCircle2, Clock, Loader2, MinusCircle, RotateCw, XCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { errorText, invoke } from "@/lib/api";
import { useAsync, useInterval } from "@/lib/hooks";
import { ENGINE_LABEL, RUN_STATUS_LABEL, usd } from "@/lib/format";
import type { AuditRun } from "@/types";
import { DataQualityBox } from "@/components/quality/DataQuality";
import type { DataQuality } from "@/lib/data-quality";
import { Alert, Button, Card, LinkButton, Loadable, PageHeader } from "@/components/ui";
import { checkOverdue } from "@/lib/run-progress";
import { partialLabel } from "@/lib/run-partial";
import { documentationProgress } from "@/lib/documentation-progress";

const STALL_MS = 3 * 60 * 1000;

type Job = {
  engine: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  duration_ms?: number | null;
  attempts?: number;
};
const PARALLEL = 5; // the audit worker runs up to 5 jobs at once

/** One row per engine with status and a spinner; estimated time remaining (PRD 12.2). */
export default function RunStatus() {
  const { runId } = useParams();
  const state = useAsync(async () => {
    if (!runId) throw new Error("Audit not found");
    const [r, j, f] = await Promise.all([
      supabase.from("audit_runs").select("*").eq("id", runId).single(),
      supabase
        .from("audit_job_runs")
        .select("engine,status,started_at,finished_at,duration_ms,attempts")
        .eq("run_id", runId)
        .eq("kind", "engine")
        .order("engine"),
      supabase.rpc("run_opportunity_totals", { p_run: runId }),
    ]).then(([r, j, f]) => [r, j, f] as const);
    if (r.error) throw r.error;
    let jobs = (j.data ?? []) as Job[];
    // Audits from before the job queue (or still preparing) fall back to the engine list.
    if (!jobs.length) {
      const old = await supabase
        .from("engine_jobs")
        .select("engine,status,started_at,finished_at")
        .eq("run_id", runId)
        .order("engine");
      jobs = (old.data ?? []) as Job[];
    }
    let visits: { review_status: string }[] = [];
    if (r.data.tier === 2) {
      const sample = await supabase.from("sample_encounters").select("review_status").eq("run_id", runId);
      if (sample.error) throw sample.error;
      visits = sample.data ?? [];
    }
    return {
      run: r.data as AuditRun,
      jobs,
      progress: documentationProgress(visits),
      findings: ((f as { data: unknown }).data ?? []) as {
        engine: string;
        dollar_impact: number | null;
        direction: string | null;
      }[],
    };
  }, [runId]);
  const run = state.data?.run;
  const jobs = state.data?.jobs ?? [];
  const busy = !!run && ["queued", "running", "scoring"].includes(run.status);
  // A run still "queued" with no check started after a few minutes never got picked up.
  const stalled =
    !!run &&
    run.status === "queued" &&
    !run.started_at &&
    !jobs.some((j) => j.started_at || j.status !== "queued") &&
    Date.now() - Date.parse(run.created_at) > STALL_MS;
  // Poll quickly while work is happening; slowly while stalled so the page stays light.
  useInterval(() => state.reload(true), stalled ? 30000 : 2000, busy);

  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [startSent, setStartSent] = useState(false);
  const restart = async () => {
    if (!run) return;
    setStarting(true);
    setStartError(null);
    try {
      await invoke("audit-action", { action: "restart", run_id: run.id });
      setStartSent(true);
      state.reload(true);
    } catch (e) {
      setStartError(errorText(e));
    } finally {
      setStarting(false);
    }
  };

  // Real per-engine timing from the job queue: average finished duration x jobs left / parallel slots.
  const durations = jobs
    .filter((j) => ["done", "skipped"].includes(j.status))
    .map(
      (j) =>
        j.duration_ms ??
        (j.finished_at && j.started_at
          ? Date.parse(j.finished_at) - Date.parse(j.started_at)
          : null),
    )
    .filter((d): d is number => d !== null);
  const avg = durations.length ? durations.reduce((s, d) => s + d, 0) / durations.length : 3000;
  const left = jobs.filter((j) => ["queued", "running"].includes(j.status)).length;
  const eta = Math.max(5, Math.round((Math.ceil(left / PARALLEL) * avg) / 1000) + 5);
  const engineFailed = jobs.some((j) => j.status === "failed");
  const overdue = checkOverdue(jobs);

  return (
    <div>
      <PageHeader
        title={
          run?.status === "draft"
            ? "Your audit is being reviewed"
            : stalled
              ? "Your audit hasn't started yet"
              : "Your audit is running"
        }
        subtitle={run ? (stalled ? "Waiting to start" : RUN_STATUS_LABEL[run.status]) : undefined}
      />
      <Loadable state={state}>
        {({ run, jobs, findings, progress }) => (
          <div className="space-y-6">
            {run.tier === 2 ? (
              <div className="space-y-2" aria-live="polite">
                <h2 className="text-xl font-semibold">{progress.reviewed} of {progress.total} visits reviewed</h2>
                {progress.failed > 0 && <p>{progress.failed} AI {progress.failed === 1 ? "review unavailable" : "reviews unavailable"}; coder review required.</p>}
                <LinkButton to={`/app/audits/${run.id}/sample`} variant="secondary">Open the sample</LinkButton>
              </div>
            ) : <OpportunityCard jobs={jobs} findings={findings} />}
            {partialLabel(run.status, jobs) && (
              <p className="text-sm font-medium">{partialLabel(run.status, jobs)}</p>
            )}
            {run.status === "draft" && run.tier === 1 && (
              <Alert kind="info" title="Your audit is being reviewed by our team">
                We'll email you shortly.
              </Alert>
            )}
            {run.status === "complete" && (
              <Alert kind="success" title="Your report is ready">
                <LinkButton to={`/app/audits/${run.id}/report`} className="mt-2">
                  Open my report
                </LinkButton>
              </Alert>
            )}
            {(run.status === "qa_pending" || run.status === "failed" || engineFailed) && (
              <Alert kind="info" title="We're finishing your report">
                Our team is doing a final check. We'll email you as soon as it is ready. Most
                reports are ready in about 30 minutes. If our team does a final quality check, it
                can take up to 1 business day.
              </Alert>
            )}
            {stalled && (
              <Alert kind="warning" title="This audit is waiting to start">
                <p>
                  It was started on {run.created_at.slice(0, 10)} but processing has not begun. You
                  don't need to start a new audit - try starting this one again.
                </p>
                {startSent && !startError && (
                  <p className="mt-2 font-medium">
                    Start request sent. This page will update as checks begin.
                  </p>
                )}
                {startError && (
                  <p className="mt-2 font-medium">
                    Couldn't start it: {startError}. Please contact support and mention this audit.
                  </p>
                )}
                <Button className="mt-3" onClick={restart} disabled={starting}>
                  {starting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Starting...
                    </>
                  ) : (
                    <>
                      <RotateCw className="h-4 w-4" />
                      Start processing again
                    </>
                  )}
                </Button>
              </Alert>
            )}
            {overdue && (
              <Alert kind="warning" title="This check is taking longer than expected">
                Our team has been notified. You can leave this page; we'll email you when your
                report is ready.
              </Alert>
            )}
            {run.tier !== 2 && busy && !stalled && !overdue && (
              <p className="text-sm text-slate-500">
                About {eta} seconds remaining. You can leave this page; we'll email you when it's
                ready.
              </p>
            )}
            {(run as { data_quality?: DataQuality | null } | null)?.data_quality && (
              <DataQualityBox
                dq={(run as unknown as { data_quality: DataQuality }).data_quality}
                orgId={run.org_id}
              />
            )}
            {run.tier !== 2 && <Card title="Checks">
              <ul className="divide-y divide-slate-100">
                {jobs.map((j) => (
                  <li
                    key={j.engine}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 text-base sm:text-sm"
                  >
                    <span>{ENGINE_LABEL[j.engine] ?? j.engine}</span>
                    <span className="flex items-center gap-2 text-slate-500">
                      {j.status === "done" && (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          Done
                        </>
                      )}
                      {j.status === "running" && (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-brand-700" />
                          Running
                        </>
                      )}
                      {j.status === "queued" && (
                        <>
                          <Clock className="h-4 w-4" />
                          Waiting
                        </>
                      )}
                      {j.status === "skipped" && (
                        <>
                          <MinusCircle className="h-4 w-4" />
                          Not enough data
                        </>
                      )}
                      {j.status === "failed" && (
                        <>
                          <XCircle className="h-4 w-4 text-amber-600" />
                          Stopped - team notified
                        </>
                      )}
                    </span>
                  </li>
                ))}
                {jobs.length === 0 && (
                  <li className="py-2 text-sm text-slate-500">
                    This audit has no engine checks (documentation audit).{" "}
                    <Link className="underline" to={`/app/audits/${run.id}/sample`}>Open the sample</Link>
                  </li>
                )}
              </ul>
            </Card>}
          </div>
        )}
      </Loadable>
    </div>
  );
}

const TOTAL_CHECKS = 12;
function OpportunityCard({
  jobs,
  findings,
}: {
  jobs: Job[];
  findings: { engine: string; dollar_impact: number | null; direction: string | null }[];
}) {
  const doneSet = new Set(
    jobs.filter((j) => j.status === "done" || j.status === "skipped").map((j) => j.engine),
  );
  const found = findings
    .filter((f) => doneSet.has(f.engine) && f.direction !== "info")
    .reduce((s, f) => s + Math.max(0, Number(f.dollar_impact) || 0), 0);
  const total = Math.max(TOTAL_CHECKS, jobs.length);
  const done = doneSet.size;
  const r = 34,
    c = 2 * Math.PI * r,
    pct = Math.min(1, done / total);
  return (
    <div className="flex flex-col gap-5 rounded-xl bg-brand-800 p-6 text-white sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="text-sm font-medium opacity-80">Revenue opportunity found so far</div>
        <div className="tabular font-serif text-4xl font-bold sm:text-5xl" aria-live="polite">
          {usd(found)}
        </div>
        <div className="mt-1 text-sm opacity-80">
          Adds up as each check finishes. Estimates only.
        </div>
      </div>
      <div className="flex items-center gap-3">
        <svg
          width="84"
          height="84"
          viewBox="0 0 84 84"
          role="img"
          aria-label={`${done} of ${total} checks done`}
        >
          <circle
            cx="42"
            cy="42"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.2"
            strokeWidth="8"
          />
          <circle
            cx="42"
            cy="42"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            transform="rotate(-90 42 42)"
            className="transition-all duration-700"
          />
          <text
            x="42"
            y="47"
            textAnchor="middle"
            fill="currentColor"
            fontSize="16"
            fontWeight="600"
          >
            {done}/{total}
          </text>
        </svg>
        <span className="text-sm opacity-80">checks done</span>
      </div>
    </div>
  );
}
