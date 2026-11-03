import { createFileRoute } from "@tanstack/react-router";

// Called by the database scheduler (pg_cron + pg_net). The caller must send the
// scheduler token kept in the database vault; it is checked by cron_token_ok().
const JOBS: Record<string, { fn: string; body: unknown }[]> = {
  hourly: [
    { fn: "daily-jobs", body: { action: "frequent" } },
    { fn: "daily-jobs", body: { action: "hourly" } },
  ],
  "audit-worker": [{ fn: "audit-worker", body: {} }],
  "connectors-nightly": [{ fn: "connectors", body: { action: "nightly" } }],
  "monthly-leie": [{ fn: "refresh-reference", body: { dataset: "leie" } }],
  "daily-sam": [],
};

// Daily SAM.gov extract reload: same short-request chain as the OIG reload.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function samStep(request: Request, token: string, db: any) {
  const fns = await import("@/backend/fns/sam-reference.server");
  const ops = await import("@/backend/fns/_shared/ops-events.server");
  let s: Step = {};
  try { s = (await request.json()) as Step; } catch { s = {}; }
  let next: Step | null;
  try {
    if (!s.phase) {
      const r = await fns.samStart(db);
      if (!r) return Response.json({ job: "daily-sam", status: "current" });
      next = { phase: "chunk", version: r.version, offset: 0, total: r.total };
    } else if (s.phase === "chunk" && s.version && typeof s.offset === "number" && typeof s.total === "number") {
      const r = await fns.samChunk(db, s.version, s.offset, s.total);
      next = r.next === null ? { phase: "finish", version: s.version, total: r.total } : { phase: "chunk", version: s.version, offset: r.next, total: r.total };
    } else if (s.phase === "finish" && s.version && typeof s.total === "number") {
      const r = await fns.samFinish(db, s.version, s.total);
      await ops.recordOp("cron_sam", true);
      return Response.json({ job: "daily-sam", status: "ok", rows: r.rows });
    } else return Response.json({ code: "BAD_REQUEST" }, { status: 400 });
  } catch (e) {
    const code = e instanceof fns.SamError ? e.code : "SAM_RELOAD_FAILED";
    await ops.recordOp("cron_sam", false, code);
    console.log(JSON.stringify({ cron: "daily-sam", status: "failed", phase: s.phase ?? "start", code }));
    return Response.json({ job: "daily-sam", status: "failed", code }, { status: 500 });
  }
  // shortcut: single-step mode (service key only) lets an operator drive a long reload one short request at a time;
  // the nested chain can exceed the ~100 s request limit for the full SAM list.
  if ((s as { single?: boolean }).single && token === process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ job: "daily-sam", status: "step", next });
  const res = await fetch(request.url, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(next) });
  return new Response(res.body, { status: res.status, headers: { "Content-Type": "application/json" } });
}

type Step = { phase?: "chunk" | "finish"; version?: string; offset?: number; total?: number };

// The exclusion reload: this request only downloads and stages the file; the
// every-minute worker cron then copies one part per minute and swaps the list when complete.
// (A chain of nested requests died at the request time limit and left a partial list.)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function leieFailed(db: any) {
  await (await import("@/backend/fns/_shared/ops-events.server")).recordOp("cron_leie", false, "LEIE_RELOAD_FAILED");
  const { sendAlert } = await import("@/backend/fns/_shared/alerts.server");
  await sendAlert(db, "reference_reload_failed", "The OIG exclusion list reload failed; the previous list is still in use.", `reference_reload_failed:${new Date().toISOString().slice(0, 10)}`).catch(() => null);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function leieStep(db: any) {
  const fns = await import("@/backend/fns/refresh-reference.server");
  try {
    const r = await fns.leieStart(db);
    console.log(JSON.stringify({ cron: "monthly-leie", status: "staged", rows: r.total }));
    return Response.json({ job: "monthly-leie", status: "started", rows: r.total }, { status: 202 });
  } catch (e) {
    await leieFailed(db);
    console.log(JSON.stringify({ cron: "monthly-leie", status: "failed", phase: "start", type: e instanceof Error ? e.name : "unknown" }));
    return Response.json({ job: "monthly-leie", status: "failed", code: "LEIE_RELOAD_FAILED" }, { status: 500 });
  }
}

/** One pending exclusion-reload step; called from the every-minute worker cron. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function leieAdvanceStep(db: any) {
  const fns = await import("@/backend/fns/refresh-reference.server");
  try {
    const r = await fns.leieAdvance(db);
    if (r?.done) {
      console.log(JSON.stringify({ cron: "monthly-leie", status: "ok", rows: r.rows }));
      await (await import("@/backend/fns/_shared/ops-events.server")).recordOp("cron_leie", true);
    }
    return r;
  } catch {
    await leieFailed(db);
    return { failed: true };
  }
}

async function handle(request: Request, job: string) {
  const steps = JOBS[job];
  if (!steps) return Response.json({ code: "NOT_FOUND" }, { status: 404 });
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });

  const { createClient } = await import("@supabase/supabase-js");
  const url = process.env.SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  // The server-only service key is also accepted so the admin Control Center can start a run.
  const { data: ok } = token === serviceKey ? { data: true } : await db.rpc("cron_token_ok" as never, { p_token: token } as never);
  if (ok !== true) return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
  if (job === "monthly-leie") {
    // service-key callers may drive one step at a time with {"phase":"advance"}
    const body = token === serviceKey ? await request.json().catch(() => ({})) : {};
    if ((body as { phase?: string }).phase === "advance") return Response.json({ job: "monthly-leie", step: await leieAdvanceStep(db) });
    return leieStep(db);
  }
  if (job === "daily-sam") return samStep(request, token, db);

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
    obs.logLine({ kind: "job", request_id: requestId, role: "scheduler", fn: `${job}/${s.fn}`, duration_ms: Date.now() - started, result: res.status });
  }
  if (job === "audit-worker") await leieAdvanceStep(db);
  console.log(JSON.stringify({ cron: job, results }));
  const allOk = Object.values(results).every((status) => status < 400);
  if (job === "hourly") {
    const started = Date.now();
    const { runAlertChecks } = await import("@/backend/fns/_shared/alerts.server");
    const alerts = await runAlertChecks(db).catch(() => ({ ok: false, results: {} }));
    if (Object.values(alerts.results).includes("sent")) await runFunction("send-email", new Request("http://internal/functions/v1/send-email", { method: "POST", headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" }, body: "{}" }));
    obs.logLine({ kind: "job", request_id: requestId, role: "scheduler", fn: "hourly/alerts", duration_ms: Date.now() - started, result: alerts.ok ? "ok" : "failed" });
  }
  if (job === "hourly") await (await import("@/backend/fns/_shared/ops-events.server")).recordOp("cron_hourly", allOk, allOk ? undefined : "STEP_FAILED");
  return Response.json({ job, results });
}

export const Route = createFileRoute("/api/public/cron/$job")({
  server: {
    handlers: {
      POST: async ({ request, params }) => handle(request, params.job),
    },
  },
});
