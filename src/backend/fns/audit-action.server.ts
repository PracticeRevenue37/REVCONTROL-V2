// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: audit-action      (the ONLY browser entry to run-audit)
// The browser never calls run-audit. This function checks the caller's JWT,
// role and organization server-side, then calls run-audit with the service role.
//
// POST { action: "restart",        run_id }                 owner of run's org, or admin
// POST { action: "rerun_engine",   run_id, engine }         admin only
// POST { action: "republish",      run_id, change_note }    admin only, note required
// POST { action: "tier2_publish",  run_id }                 admin, assigned coder, or owner;
//                                                           only when tier=2 and status='scoring'
// org_id / user_id / role are never read from the body; run_id is only a lookup
// key and is checked against the caller's organization/assignment.
// Responses: { ok: true, ... } or { code, error } with a SAFE_CODES code.
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
// =====================================================================
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { safeBody, safeLog, type SafeCode } from "./_shared/safe-error.server";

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
const fail = (code: SafeCode, s: number, extra: Record<string, unknown> = {}) =>
  json(safeBody(code, extra), s);

const ENGINES = [
  "denials",
  "ar",
  "ncci",
  "underpayment",
  "em_distribution",
  "modifiers",
  "icd10",
  "hygiene",
  "specialty",
  "exclusion",
  "enrollment",
  "workflow",
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Caller = { isAdmin: boolean; isOwner: boolean; isCoder: boolean };
export type Run = { tier: number; status: string };

export function currentAssignedCoder(role: unknown, assignments: unknown[] | null): boolean {
  return role === "coder" && (assignments ?? []).length > 0;
}

/** Pure permission rules (unit-tested). */
export function decide(action: string, c: Caller, run: Run, note?: string): SafeCode | null {
  switch (action) {
    case "restart":
      if (!c.isAdmin && !c.isOwner) return "FORBIDDEN";
      if (run.tier !== 1) return "INVALID_STATE";
      if (!["queued", "failed"].includes(run.status))
        return run.status === "running" || run.status === "scoring"
          ? "ALREADY_RUNNING"
          : "INVALID_STATE";
      return null;
    case "rerun_engine":
      return c.isAdmin ? null : "ADMIN_ONLY";
    case "republish":
      if (!c.isAdmin) return "ADMIN_ONLY";
      if (!note || !note.trim()) return "NOTE_REQUIRED";
      return null;
    case "tier2_publish":
      if (!c.isAdmin && !c.isCoder && !c.isOwner) return "FORBIDDEN";
      if (run.tier !== 2 || run.status !== "scoring") return "INVALID_STATE";
      return null;
    default:
      return "VALIDATION_FAILED";
  }
}

async function callRunAudit(
  url: string,
  key: string,
  body: Record<string, unknown>,
  out?: { result?: Record<string, unknown> },
) {
  const res = await fetch(`${url}/functions/v1/run-audit`, {
    method: "POST",
    signal: AbortSignal.timeout(25000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (out) {
    try {
      out.result = await res.json();
    } catch {
      /* ignore */
    }
  }
  return res.ok || res.status === 202;
}

/** Only pass back whitelisted, non-PHI publish fields. */
export function publishReply(r: Record<string, unknown> = {}) {
  if (typeof r.code === "string") return null;
  return {
    ok: true,
    already_published: r.already_published === true,
    version: typeof r.version === "number" ? r.version : null,
    held: r.held === true,
  };
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("VALIDATION_FAILED", 405);
  const url = Deno.env.get("SUPABASE_URL")!,
    anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || token === anon) return fail("NOT_SIGNED_IN", 401);

  let body: { action?: string; run_id?: string; engine?: string; change_note?: string };
  try {
    body = await req.json();
  } catch {
    return fail("VALIDATION_FAILED", 400);
  }
  const action = String(body.action ?? "");
  if (!body.run_id || !UUID.test(body.run_id)) return fail("VALIDATION_FAILED", 400);
  if (action === "rerun_engine" && !ENGINES.includes(String(body.engine)))
    return fail("VALIDATION_FAILED", 400);
  const note = typeof body.change_note === "string" ? body.change_note.trim().slice(0, 500) : "";

  const userDb = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: u } = await userDb.auth.getUser(token);
  if (!u?.user) return fail("NOT_SIGNED_IN", 401);
  const uid = u.user.id;

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin: SupabaseClient = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: run } = await admin
    .from("audit_runs")
    .select("id,org_id,tier,status")
    .eq("id", body.run_id)
    .maybeSingle();
  if (!run) return fail("NOT_FOUND", 404);

  const [{ data: isAdmin }, { data: prof }, { data: asg }] = await Promise.all([
    userDb.rpc("is_admin"),
    admin.from("profiles").select("org_id,role").eq("id", uid).maybeSingle(),
    admin
      .from("org_assignments")
      .select("assignment")
      .eq("user_id", uid)
      .eq("org_id", run.org_id)
      .eq("assignment", "coder"),
  ]);
  const caller: Caller = {
    isAdmin: !!isAdmin,
    isOwner: prof?.org_id === run.org_id && prof?.role === "practice_owner",
    isCoder: currentAssignedCoder(prof?.role, asg),
  };
  // Another org's user gets NOT_FOUND (no existence leak).
  if (!caller.isAdmin && !caller.isCoder && prof?.org_id !== run.org_id)
    return fail("NOT_FOUND", 404);

  let denied = decide(action, caller, run as Run, note);
  if (!denied && action === "tier2_publish") {
    // QA-complete: every reviewable sampled encounter must be qa_complete.
    const { count } = await admin
      .from("sample_encounters")
      .select("id", { count: "exact", head: true })
      .eq("run_id", run.id)
      .neq("note_status", "unavailable")
      .neq("review_status", "qa_complete");
    if (count === null || count > 0) denied = "INVALID_STATE";
  }
  if (denied) {
    safeLog(denied, `audit_action:${action}`, { run_id: run.id });
    const s =
      denied === "ALREADY_RUNNING"
        ? 409
        : denied === "INVALID_STATE" || denied === "NOTE_REQUIRED"
          ? 400
          : 403;
    return fail(denied, s);
  }

  const log = (a: string) =>
    admin.from("audit_log").insert({
      actor_id: uid,
      org_id: run.org_id,
      action: a,
      entity: "audit_runs",
      entity_id: run.id,
    });

  try {
    if (action === "restart") {
      // Atomic claim: only one caller can move queued/failed -> running.
      const { data: claimed } = await admin
        .from("audit_runs")
        .update({ status: "running", started_at: new Date().toISOString() })
        .eq("id", run.id)
        .in("status", ["queued", "failed"])
        .select("id");
      if (!claimed?.length) return fail("ALREADY_RUNNING", 409);
      const { data: others } = await admin
        .from("audit_runs")
        .select("id")
        .eq("org_id", run.org_id)
        .eq("tier", 1)
        .in("status", ["queued", "running", "scoring"])
        .neq("id", run.id)
        .limit(1);
      if (others?.length) {
        await admin.from("audit_runs").update({ status: run.status }).eq("id", run.id);
        return fail("ALREADY_RUNNING", 409);
      }
      await log("restart_audit");
      const ok = await callRunAudit(url, serviceKey, { run_id: run.id });
      if (!ok) {
        safeLog("DEPENDENCY_UNAVAILABLE", "audit_action:restart", { run_id: run.id });
        return fail("DEPENDENCY_UNAVAILABLE", 503);
      }
      return json({ ok: true, status: "running" });
    }
    if (action === "rerun_engine") {
      const { error } = await userDb.rpc("admin_rerun_engine", {
        p_run: run.id,
        p_engine: body.engine,
      }); // logs rerun_engine:<engine>
      if (error) {
        safeLog("DATABASE_OPERATION_FAILED", "audit_action:rerun", { run_id: run.id });
        return fail("DATABASE_OPERATION_FAILED", 500);
      }
      const ok = await callRunAudit(url, serviceKey, { run_id: run.id });
      return ok ? json({ ok: true }) : fail("DEPENDENCY_UNAVAILABLE", 503);
    }
    // republish / tier2_publish -> run-audit publish inserts a NEW report version; prior versions are kept.
    await log(action === "republish" ? "republish_report" : "tier2_publish_request");
    const out: { result?: Record<string, unknown> } = {};
    const ok = await callRunAudit(
      url,
      serviceKey,
      {
        run_id: run.id,
        // republish is quiet in run-audit (no CRM sync, no email); tier2_publish keeps the normal publish.
        action: action === "republish" ? "republish" : "publish",
        actor_id: uid,
        change_note: action === "republish" ? note : null,
      },
      out,
    );
    const reply = ok ? publishReply(out.result) : null;
    return reply
      ? json(reply)
      : fail(ok ? "DATABASE_OPERATION_FAILED" : "DEPENDENCY_UNAVAILABLE", ok ? 500 : 503);
  } catch {
    safeLog("INTERNAL_ERROR", `audit_action:${action}`, { run_id: run.id });
    return fail("INTERNAL_ERROR", 500);
  }
}

if (!Deno.env.get("AUDIT_ACTION_TEST")) Deno.serve(handler);
