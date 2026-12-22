// Audit queue worker (PRD 15 "Queue and job rules", PRD 18.1).
// Woken by start-audit (immediately) and by the scheduler (every minute, only when work waits).
// Takes up to 5 ready jobs from the audit_jobs queue, runs them in parallel, records timing,
// and lets the database schedule retries (2 retries, 30 s / 60 s backoff) and next steps.
// Service-role only.
// eslint-disable
import { makeDeno } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { codeForSqlState, safeLog, safeBody } from "./_shared/safe-error.server";
import {
  buildNarrative,
  publishQueued,
  refreshNpiLookups,
  runEngineOnce,
  samChecks,
} from "./run-audit.server";

import type { Narrative } from "@/types";

const BATCH = 5;
type Job = {
  row_id: string;
  run_id: string;
  org_id: string;
  engine: string;
  kind: "prepare" | "engine" | "step";
  attempts: number;
};
type Outcome = {
  status: "done" | "skipped" | "failed";
  code?: string;
  result?: Record<string, unknown>;
};

export async function runJob(db: SupabaseClient, job: Job): Promise<Outcome> {
  if (job.kind === "prepare") {
    // Public registry lookups before the engines (best-effort, as before).
    try {
      await refreshNpiLookups(db, job.org_id);
    } catch {
      safeLog("DEPENDENCY_UNAVAILABLE", "nppes", { run_id: job.run_id });
    }
    try {
      await samChecks(db, job.run_id, job.org_id);
    } catch {
      safeLog("DEPENDENCY_UNAVAILABLE", "sam", { run_id: job.run_id });
    }
    return { status: "done" };
  }
  if (job.kind === "engine") return runEngineOnce(db, job.run_id, job.engine, job.row_id);
  if (job.engine === "_scoring") {
    await db.from("audit_runs").update({ status: "scoring" }).eq("id", job.run_id);
    const scored = await db.rpc("score_audit", { p_run: job.run_id }); // updates only: safe to repeat
    if (scored.error) return { status: "failed", code: codeForSqlState(scored.error.code) };
    return { status: "done" };
  }
  const { data: row } = await db
    .from("audit_job_runs")
    .select("result")
    .eq("id", job.row_id)
    .single();
  const stored = (row?.result ?? {}) as {
    base_version?: number;
    narrative?: Narrative;
  };
  if (job.engine === "_narrative") {
    const narrative = await buildNarrative(db, job.run_id);
    return { status: "done", result: { ...stored, narrative } };
  }
  if (job.engine === "_publish") {
    const { data: n } = await db
      .from("audit_job_runs")
      .select("result")
      .eq("run_id", job.run_id)
      .eq("engine", "_narrative")
      .maybeSingle();
    const narrative = (n?.result as { narrative?: Narrative } | null)?.narrative;
    const r = await publishQueued(db, job.run_id, stored.base_version ?? 0, narrative);
    return { status: "done", result: { ...stored, report_id: r.report_id, version: r.version } };
  }
  return { status: "failed", code: "VALIDATION_FAILED" };
}

/** Records claim usage once a Tier 1 run is complete. Idempotent; a failure here never fails the engine job. */
async function recordTier1Usage(db: SupabaseClient, runId: string) {
  try {
    const { data } = await db
      .from("audit_runs")
      .select("status,tier")
      .eq("id", runId)
      .maybeSingle();
    if (data?.status === "complete" && data?.tier === 1)
      await db.rpc("billing_record_run_usage" as never, { p_run: runId } as never);
  } catch {
    safeLog("DATABASE_OPERATION_FAILED", "billing_usage");
  }
}

export async function workOnce(db: SupabaseClient) {
  const { data, error } = await db.rpc("audit_claim_jobs", { p_limit: BATCH });
  if (error) {
    safeLog("DATABASE_OPERATION_FAILED", "audit_worker_claim");
    return { claimed: 0, results: [] as string[] };
  }
  const jobs = (data ?? []) as Job[];
  const results = await Promise.all(
    jobs.map(async (job) => {
      let out: Outcome;
      try {
        out = await runJob(db, job);
      } catch (e) {
        const raw = e instanceof Error ? e.message : "";
        out = { status: "failed", code: /^[A-Z][A-Z_]{2,40}$/.test(raw) ? raw : "INTERNAL_ERROR" }; // never raw text
      }
      const fin = await db.rpc("audit_job_finish", {
        p_row: job.row_id,
        p_status: out.status,
        p_error: out.code ?? null,
        p_result: out.result ?? null,
      });
      await recordTier1Usage(db, job.run_id);
      if (out.status === "failed")
        safeLog("ENGINE_FAILED", "audit_job", {
          run_id: job.run_id,
          engine: job.engine,
          attempt: job.attempts,
        });
      return `${job.engine}:${fin.data ?? "error"}`;
    }),
  );
  // Chain: wake another worker only if more work is ready (the database checks).
  if (jobs.length) await db.rpc("audit_wake_worker");
  return { claimed: jobs.length, results };
}

export async function handler(req: Request): Promise<Response> {
  const url = Deno.env.get("SUPABASE_URL")!,
    serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!serviceKey || token !== serviceKey)
    return Response.json(safeBody("FORBIDDEN"), { status: 403 });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { advanceUpload } = await import("./upload-worker.server");
  const upload = await advanceUpload(db);
  if (upload.status !== "idle" && upload.status !== "not_installed")
    return Response.json({ upload });
  const result = await workOnce(db);
  const { advanceReferences } = await import("./reference-worker.server");
  await advanceReferences(db);
  return Response.json(result);
}

if (!Deno.env.get("AUDIT_WORKER_TEST")) Deno.serve(handler);
