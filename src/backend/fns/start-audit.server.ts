// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: start-audit                         (Phase 1 orchestration)
// Starts one Tier 1 audit for the caller's own organization, then hands the
// run to the existing `run-audit` worker in the background.
//
// Request:  POST {}  with the signed-in user's JWT (body is ignored; org_id
//           from the browser is NEVER trusted).
// Success:  200 { run_id, status: "queued", warning }
// Failure:  4xx { code, error }   code is one of:
//   not_signed_in | no_profile | not_owner | baa_missing | missing_835 |
//   missing_claims_file | no_claims | already_running | payer_types | start_failed
//
// All checks run as the user (RLS applies). Inserts are done by the existing
// security-definer RPC public.start_audit(), which re-checks owner/BAA/duplicate
// rules inside one transaction and writes the audit_log row (no PHI).
// No PHI is logged or returned: only counts, ids and fixed messages.
//
// Secrets (names only): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
// =====================================================================
import { createClient } from "@supabase/supabase-js";
import { logLine } from "./_shared/observability.server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
const fail = (code: string, error: string, s = 400) => json({ code, error }, s);

export const MESSAGES = {
  not_signed_in: "Please sign in again.",
  no_profile: "Your account is not linked to a practice yet.",
  not_owner: "Only the practice owner can start an audit.",
  baa_missing: "Please sign the BAA before starting your audit.",
  missing_835: "Upload and finish processing an 835 remittance file or payment detail report.",
  missing_claims_file: "Upload an 837P claim file or charge-detail report.",
  no_claims: "We could not find any claims in your uploaded files yet.",
  already_running: "An audit is already running for this practice.",
  data_blocking:
    "Some required data is missing. Open the Upload center to see what to fix before the audit can start.",
  start_failed: "We couldn't start your audit. Please try again or contact support.",
} as const;

/** Map a database exception to a fixed, PHI-free code. Never echo raw text except the payer-type rule (numbers only). */
export function mapDbError(msg: string): { code: string; error: string } {
  if (/PLAN_LIMIT:/.test(msg))
    return { code: "plan_limit", error: msg.replace(/^.*?PLAN_LIMIT:\s*/s, "") };
  if (/practice owner/i.test(msg)) return { code: "not_owner", error: MESSAGES.not_owner };
  if (/BAA/i.test(msg)) return { code: "baa_missing", error: MESSAGES.baa_missing };
  if (/already running/i.test(msg))
    return { code: "already_running", error: MESSAGES.already_running };
  if (/being reviewed by our team/i.test(msg))
    return {
      code: "under_review",
      error: "Your audit is being reviewed by our team — we'll email you shortly.",
    };
  if (/active_tier1/i.test(msg) || /duplicate key/i.test(msg))
    return { code: "already_running", error: MESSAGES.already_running };
  const m = msg.match(/Payer type is known for only ([\d.]+) percent/i);
  if (m)
    return {
      code: "payer_types",
      error: `Payer type is set for only ${m[1]}% of claim dollars (95% needed). Please set payer types in Settings > Payers.`,
    };
  if (/upload and process/i.test(msg))
    return { code: "missing_claims_file", error: MESSAGES.missing_claims_file };
  return { code: "start_failed", error: MESSAGES.start_failed };
}

export async function handler(req: Request): Promise<Response> {
  const startedAt = Date.now();
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("method", "Method not allowed", 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || token === anon) return fail("not_signed_in", MESSAGES.not_signed_in, 401);

  const db = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: u } = await db.auth.getUser(token);
  if (!u?.user) return fail("not_signed_in", MESSAGES.not_signed_in, 401);

  // Organization + role come from the profile row (RLS: own row only).
  const { data: prof } = await db
    .from("profiles")
    .select("org_id,role")
    .eq("id", u.user.id)
    .maybeSingle();
  if (!prof?.org_id) return fail("no_profile", MESSAGES.no_profile, 403);
  if (prof.role !== "practice_owner") return fail("not_owner", MESSAGES.not_owner, 403);
  const org = prof.org_id as string;

  const { data: baa } = await db.rpc("has_signed_baa");
  if (!baa) return fail("baa_missing", MESSAGES.baa_missing, 409);

  const { data: active } = await db
    .from("audit_runs")
    .select("id")
    .eq("org_id", org)
    .eq("tier", 1)
    .in("status", ["queued", "running", "scoring"])
    .limit(1);
  if (active?.length)
    return json(
      {
        code: "already_running",
        error: MESSAGES.already_running,
        run_id: active[0].id,
        status: "active",
      },
      409,
    );

  const { data: files } = await db
    .from("files")
    .select("detected_type")
    .eq("org_id", org)
    .eq("status", "parsed");
  const types = new Set(
    (files ?? []).map((f: { detected_type: string | null }) => f.detected_type),
  );
  if (!types.has("835") && !types.has("payment_detail") && !types.has("charge_payment"))
    return fail("missing_835", MESSAGES.missing_835, 409);
  if (!types.has("837P") && !types.has("charge_detail") && !types.has("charge_payment"))
    return fail("missing_claims_file", MESSAGES.missing_claims_file, 409);

  const { count } = await db
    .from("claims")
    .select("id", { count: "exact", head: true })
    .eq("org_id", org);
  if (!count) return fail("no_claims", MESSAGES.no_claims, 409);

  // Data quality: block only when required data is missing; everything else is a warning.
  const { data: dq } = await db.rpc("data_quality_report", { p_org: org });
  if ((dq as { blocking?: boolean } | null)?.blocking) {
    return json(
      {
        code: "data_blocking",
        error: MESSAGES.data_blocking,
        reasons: (dq as { blocking_reasons?: string[] }).blocking_reasons ?? [],
      },
      409,
    );
  }

  // Create run + 12 engine jobs + audit_log entry (atomic, security definer).
  const { data: runId, error } = await db.rpc("start_audit");
  if (error || !runId) {
    const mapped = mapDbError(error?.message ?? "");
    console.error(`start-audit refused: org=${org} code=${mapped.code}`); // ids + code only, no PHI
    return json(mapped, mapped.code === "start_failed" ? 500 : 409);
  }

  // Score snapshot for status page and report; server-only since the 4 Nov security review (caller already authorised above).
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.rpc("record_run_data_quality", { p_run: runId });
  const { data: run } = await db
    .from("audit_runs")
    .select("totals,status")
    .eq("id", runId)
    .single();
  const warning = (run?.totals as { data_warning?: string } | null)?.data_warning ?? null;

  // Held for admin review (possible repeat free audit): nothing to hand off until an admin approves.
  if (run?.status === "draft") return json({ run_id: runId, status: "held", warning });

  // Hand off to the audit job queue: run-audit only enqueues the jobs and wakes the worker,
  // so this returns within a second whatever the practice size.
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (serviceKey) {
    const kick = fetch(`${url}/functions/v1/run-audit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ run_id: runId }),
    }).catch(() => console.error(`start-audit: run-audit unreachable for run ${runId}`));
    const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
      .EdgeRuntime;
    if (rt) rt.waitUntil(kick);
    else await kick;
  }

  logLine({ kind: "job", request_id: runId, role: "service", fn: "start-audit", duration_ms: Date.now() - startedAt, result: "ok" });
  return json({ run_id: runId, status: "queued", warning });
}

if (!Deno.env.get("START_AUDIT_TEST")) Deno.serve(handler);
