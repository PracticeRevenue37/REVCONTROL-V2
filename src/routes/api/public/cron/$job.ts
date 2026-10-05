import { createFileRoute } from "@tanstack/react-router";

// Called by the database scheduler (pg_cron + pg_net). The caller must send the
// scheduler token kept in the database vault; it is checked by cron_token_ok().
const JOBS: Record<string, { fn: string; body: unknown }[]> = {
  hourly: [
    { fn: "daily-jobs", body: { action: "frequent" } },
    { fn: "daily-jobs", body: { action: "hourly" } },
  ],
  "monthly-leie": [{ fn: "refresh-reference", body: { dataset: "leie" } }],
};

async function handle(request: Request, job: string) {
  const steps = JOBS[job];
  if (!steps) return Response.json({ code: "NOT_FOUND" }, { status: 404 });
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });

  const { createClient } = await import("@supabase/supabase-js");
  const url = process.env.SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: ok } = await db.rpc("cron_token_ok" as never, { p_token: token } as never);
  if (ok !== true) return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });

  const { runFunction } = await import("@/backend/fns/registry.server");
  const results: Record<string, number> = {};
  for (const s of steps) {
    const res = await runFunction(
      s.fn,
      new Request(`http://internal/functions/v1/${s.fn}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(s.body),
      }),
    );
    results[`${s.fn}:${JSON.stringify(s.body)}`] = res.status;
  }
  console.log(JSON.stringify({ cron: job, results }));
  return Response.json({ job, results });
}

export const Route = createFileRoute("/api/public/cron/$job")({
  server: {
    handlers: {
      POST: async ({ request, params }) => handle(request, params.job),
    },
  },
});
