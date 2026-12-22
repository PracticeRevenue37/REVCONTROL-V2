import { createFileRoute } from "@tanstack/react-router";
import { dispatchMonitoring } from "@/lib/monitoring-dispatch";

// Called by the database scheduler (pg_cron + pg_net). The caller must send the
// scheduler token kept in the database vault; it is checked by cron_token_ok().
const JOBS: Record<string, { fn: string; body: unknown }[]> = {
  hourly: [
    { fn: "daily-jobs", body: { action: "frequent" } },
    { fn: "daily-jobs", body: { action: "hourly" } },
    // Idempotent billing reconcile: grace enforcement and claim usage for recent Tier 1 runs.
    { fn: "billing", body: { action: "daily" } },
  ],
  "audit-worker": [
    { fn: "audit-worker", body: {} },
    { fn: "chart-review", body: { action: "tick" } },
  ],
  "connectors-nightly": [{ fn: "connectors", body: { action: "nightly" } }],
  "monthly-leie": [{ fn: "refresh-reference", body: { dataset: "leie" } }],
  "daily-sam": [],
};

// Reserve saved work; the minute worker advances it without nested requests.
async function samStep(db: import("@supabase/supabase-js").SupabaseClient) {
  const { samStart } = await import("@/backend/fns/sam-reference.server");
  try {
    return Response.json({ job: "daily-sam", ...(await samStart(db)) }, { status: 202 });
  } catch {
    return Response.json({ code: "SAM_START_FAILED" }, { status: 500 });
  }
}

// The exclusion reload: this request only downloads and stages the file; the
// every-minute worker cron then copies one part per minute and swaps the list when complete.
// (A chain of nested requests died at the request time limit and left a partial list.)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function leieFailed(db: any) {
  await (
    await import("@/backend/fns/_shared/ops-events.server")
  ).recordOp("cron_leie", false, "LEIE_RELOAD_FAILED");
  const { sendReferenceFailure } = await import("@/backend/fns/_shared/alerts.server");
  await sendReferenceFailure(
    db,
    "leie",
    "The OIG exclusion list reload failed; the previous list is still in use.",
  ).catch(() => null);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function leieStep(db: any) {
  const fns = await import("@/backend/fns/refresh-reference.server");
  try {
    const r = await fns.leieStart(db);
    // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
    console.log(JSON.stringify({ cron: "monthly-leie", status: r.status }));
    return Response.json({ job: "monthly-leie", ...r }, { status: 202 });
  } catch (e) {
    await leieFailed(db);
    // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
    console.log(
      JSON.stringify({
        cron: "monthly-leie",
        status: "failed",
        phase: "start",
        type: e instanceof Error ? e.name : "unknown",
      }),
    );
    return Response.json(
      { job: "monthly-leie", status: "failed", code: "LEIE_RELOAD_FAILED" },
      { status: 500 },
    );
  }
}

/** One pending exclusion-reload step; called from the every-minute worker cron. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function leieAdvanceStep(db: any) {
  const fns = await import("@/backend/fns/refresh-reference.server");
  try {
    const r = await fns.leieAdvance(db);
    if (r?.done) {
      // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
      console.log(JSON.stringify({ cron: "monthly-leie", status: "ok", rows: r.rows }));
      await (await import("@/backend/fns/_shared/ops-events.server")).recordOp("cron_leie", true);
    }
    return r;
  } catch {
    await leieFailed(db);
    return { failed: true };
  }
}

export async function handle(request: Request, job: string) {
  const steps = JOBS[job];
  if (!steps) return Response.json({ code: "NOT_FOUND" }, { status: 404 });
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });

  const { createClient } = await import("@supabase/supabase-js");
  const url = process.env.SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  // The server-only service key is also accepted so the admin Control Center can start a run.
  const { data: ok } =
    token === serviceKey
      ? { data: true }
      : await db.rpc("cron_token_ok" as never, { p_token: token } as never);
  if (ok !== true) return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
  if (job === "monthly-leie") {
    // service-key callers may drive one step at a time with {"phase":"advance"}
    const body = token === serviceKey ? await request.json().catch(() => ({})) : {};
    if ((body as { phase?: string }).phase === "advance")
      return Response.json({ job: "monthly-leie", step: await leieAdvanceStep(db) });
    return leieStep(db);
  }
  if (job === "daily-sam") return samStep(db);

  const { runFunction } = await import("@/backend/fns/registry.server");
  const results: Record<string, number> = {};
  const obs = await import("@/backend/fns/_shared/observability.server");
  const requestId = crypto.randomUUID();
  for (const s of steps) {
    const started = Date.now();
    const res = await runFunction(
      s.fn,
      new Request(`http://internal/functions/v1/${s.fn}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(s.body),
      }),
    );
    results[`${s.fn}:${JSON.stringify(s.body)}`] = res.status;
    obs.logLine({
      kind: "job",
      request_id: requestId,
      role: "scheduler",
      fn: `${job}/${s.fn}`,
      duration_ms: Date.now() - started,
      result: res.status,
    });
  }

  const monitoringStarted = Date.now();
  const monitoring = job === "hourly" ? await dispatchMonitoring(() => db.rpc("monitoring_dispatch_due")) : undefined;
  if (monitoring) {
    // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
    console.log(JSON.stringify({ cron: "hourly", monitoring }));
    obs.logLine({ kind: "job", request_id: requestId, role: "scheduler", fn: "hourly/monitoring", duration_ms: Date.now() - monitoringStarted, result: monitoring.status });
  }
  // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
  console.log(JSON.stringify({ cron: job, results }));
  const allOk = Object.values(results).every((status) => status < 400) && monitoring?.status !== "failed";
  if (job === "hourly") {
    const started = Date.now();
    const { runAlertChecks } = await import("@/backend/fns/_shared/alerts.server");
    const alerts = await runAlertChecks(db).catch(() => ({ ok: false, results: {} }));
    if (Object.values(alerts.results).includes("sent"))
      await runFunction(
        "send-email",
        new Request("http://internal/functions/v1/send-email", {
          method: "POST",
          headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
          body: "{}",
        }),
      );
    obs.logLine({
      kind: "job",
      request_id: requestId,
      role: "scheduler",
      fn: "hourly/alerts",
      duration_ms: Date.now() - started,
      result: alerts.ok ? "ok" : "failed",
    });
  }
  if (job === "hourly")
    await (
      await import("@/backend/fns/_shared/ops-events.server")
    ).recordOp("cron_hourly", allOk, allOk ? undefined : "STEP_FAILED");
  return Response.json({ job, results, ...(monitoring ? { monitoring } : {}) });
}

export const Route = createFileRoute("/api/public/cron/$job")({
  server: {
    handlers: {
      POST: async ({ request, params }) => handle(request, params.job),
    },
  },
});
