// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: daily-jobs                      (PRD 13.3, 14.3, 18.3, 19.2, 15 queue rules)
// Called by pg_cron (migration 0015) with the service role.
//
//   { action: "frequent" }  every 5 min: send emails, push CRM, send ad conversions, resume stuck audit runs
//   { action: "hourly" }    upload reminders (2 and 5 days), admin alerts, retention purge,
//                           approved deletion requests, 90-day re-audit reminders
//   { action: "process_deletions" }  admin: run approved deletions now
// =====================================================================
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { formatTicketDue, formatTicketNumber } from "@/lib/support-sla";

const url = () => Deno.env.get("SUPABASE_URL")!;
const serviceKey = () => Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function call(name: string, body: unknown) {
  try {
    const r = await fetch(`${url()}/functions/v1/${name}`, {
      method: "POST",
      signal: AbortSignal.timeout(25000),
      headers: { Authorization: `Bearer ${serviceKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.status;
  } catch {
    console.error("BACKGROUND_CALL_FAILED");
    return 0;
  }
}
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

// ---------- ad conversions (PRD 13.6) ----------
// Meta Conversions API: META_PIXEL_ID + META_CAPI_TOKEN. GA4 Measurement Protocol: GA4_MEASUREMENT_ID + GA4_API_SECRET.
// Sent only with the visitor's ad-cookie consent; only a SHA-256 email hash, the event name and click IDs are sent.
const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
const META_EVENT: Record<string, string> = {
  lead_submitted: "Lead",
  baa_signed: "CompleteRegistration",
  report_delivered: "SubmitApplication",
  tier2_requested: "Schedule",
};
type Conversion = {
  id: number;
  event: string;
  event_time: number;
  email: string | null;
  consent: boolean;
  gclid: string | null;
  fbclid: string | null;
  captured_at: string | null;
  utm_source: string | null;
  utm_campaign: string | null;
};

export async function sendConversions(db: SupabaseClient) {
  const trackingDisabled =
    (Deno.env.get("TRACKING_ON_APP") ?? "").trim().toLowerCase() === "false";
  const meta = { pixel: Deno.env.get("META_PIXEL_ID"), token: Deno.env.get("META_CAPI_TOKEN") };
  const ga = { id: Deno.env.get("GA4_MEASUREMENT_ID"), secret: Deno.env.get("GA4_API_SECRET") };
  const { data: rows } = await db
    .from("conversion_events")
    .select("id,attempts")
    .in("status", ["pending", "failed"])
    .lt("attempts", 5)
    .order("id")
    .limit(50);
  const res = { sent: 0, skipped: 0, failed: 0 };
  for (const row of rows ?? []) {
    const set = (patch: Record<string, unknown>) =>
      db.from("conversion_events").update(patch).eq("id", row.id);
    if (trackingDisabled) {
      await set({ status: "skipped", error: "tracking disabled on app" });
      res.skipped++;
      continue;
    }
    const { data: c } = (await db.rpc("conversion_payload", { p_id: row.id })) as {
      data: Conversion | null;
    };
    if (!c || !c.consent || !c.email || (!(meta.pixel && meta.token) && !(ga.id && ga.secret))) {
      await set({
        status: "skipped",
        error: !c?.consent ? "no ad consent" : "no ad platform configured",
      });
      res.skipped++;
      continue;
    }
    try {
      const em = await sha256(c.email);
      if (meta.pixel && meta.token) {
        // fbc format: fb.1.<click time ms>.<fbclid>
        const fbc = c.fbclid
          ? `fb.1.${c.captured_at ? Date.parse(c.captured_at) : c.event_time * 1000}.${c.fbclid}`
          : undefined;
        const r = await fetch(
          `https://graph.facebook.com/v19.0/${meta.pixel}/events?access_token=${encodeURIComponent(meta.token)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(15000),
            body: JSON.stringify({
              data: [
                {
                  event_name: META_EVENT[c.event] ?? c.event,
                  event_time: c.event_time,
                  event_id: `conv-${c.id}`,
                  action_source: "website",
                  user_data: { em: [em], ...(fbc ? { fbc } : {}) },
                  custom_data: {
                    funnel_step: c.event,
                    utm_source: c.utm_source,
                    utm_campaign: c.utm_campaign,
                  },
                },
              ],
            }),
          },
        );
        if (!r.ok) throw new Error(`Meta ${r.status}: ${(await r.text()).slice(0, 200)}`);
      }
      if (ga.id && ga.secret) {
        const r = await fetch(
          `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(ga.id)}&api_secret=${encodeURIComponent(ga.secret)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(15000),
            body: JSON.stringify({
              client_id: `srv.${em.slice(0, 16)}`,
              user_id: em,
              timestamp_micros: c.event_time * 1_000_000,
              events: [
                {
                  name: c.event,
                  params: {
                    gclid: c.gclid ?? undefined,
                    source: c.utm_source ?? undefined,
                    campaign: c.utm_campaign ?? undefined,
                  },
                },
              ],
            }),
          },
        );
        if (!r.ok) throw new Error(`GA4 ${r.status}`);
      }
      await set({
        status: "sent",
        sent_at: new Date().toISOString(),
        error: null,
        attempts: row.attempts + 1,
      });
      res.sent++;
    } catch (e) {
      await set({
        status: "failed",
        error: e instanceof Error ? e.message : String(e),
        attempts: row.attempts + 1,
      });
      res.failed++;
    }
  }
  return res;
}

export async function resumeRuns(db: SupabaseClient) {
  const out: string[] = [];
  const recovered = await db.rpc("audit_recover_missing_queue");
  if (recovered.error) throw new Error("QUEUE_RECOVERY_FAILED");
  if (recovered.data > 0) {
    const wake = await db.rpc("audit_wake_worker");
    if (wake.error) throw new Error("QUEUE_WAKE_FAILED");
  }
  // Tier 1 queued or running with no progress (browser closed, outage): run-audit picks up remaining engines
  const { data: t1 } = await db
    .from("audit_runs")
    .select("id,status,started_at,created_at")
    .eq("tier", 1)
    .in("status", ["queued", "running"]);
  for (const r of t1 ?? []) {
    const since = r.started_at ?? r.created_at;
    if ((r.status === "queued" && since < ago(2)) || (r.status === "running" && since < ago(20))) {
      await db
        .from("engine_jobs")
        .update({ status: "queued" })
        .eq("run_id", r.id)
        .eq("status", "running");
      await call("run-audit", { run_id: r.id });
      out.push(r.id);
    }
  }
  // Tier 2 scored after QA -> publish; chart review interrupted -> continue
  const { data: t2 } = await db
    .from("audit_runs")
    .select("id,status")
    .eq("tier", 2)
    .in("status", ["scoring", "running"]);
  for (const r of t2 ?? []) {
    if (r.status === "scoring") {
      await call("run-audit", { run_id: r.id, action: "publish" });
      out.push(r.id);
      continue;
    }
    const { count } = await db
      .from("sample_encounters")
      .select("id", { count: "exact", head: true })
      .eq("run_id", r.id)
      .eq("review_status", "pending");
    if ((count ?? 0) > 0) {
      await call("chart-review", { action: "review", run_id: r.id });
      out.push(r.id);
    }
  }
  return out;
}

/** One PHI-free daily proof line; purging stays held, so purged is always 0. */
export async function logRetentionDryRun(db: SupabaseClient, due: number) {
  const counts = { due, held: due, purged: 0 };
  try {
    const now = new Date();
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + 86_400_000);
    // shortcut: sequential hourly jobs only; atomic cross-worker dedupe needs approved SQL.
    const existing = await db
      .from("audit_log")
      .select("id")
      .like("action", "retention\\_dry\\_run:%")
      .gte("at", start.toISOString())
      .lt("at", end.toISOString())
      .limit(1);
    if (existing.error) return "RETENTION_DRY_RUN_LOG_FAILED";
    if (existing.data?.length) return "already_logged";
    const { error } = await db.from("audit_log").insert({
      org_id: "00000000-0000-0000-0000-000000000001",
      actor_id: null,
      action: "retention_dry_run:" + JSON.stringify(counts),
      entity: "retention",
      entity_id: null,
      at: now.toISOString(),
    });
    return error ? "RETENTION_DRY_RUN_LOG_FAILED" : "ok";
  } catch {
    return "RETENTION_DRY_RUN_LOG_FAILED";
  }
}

export async function purge(db: SupabaseClient, orgId: string, reason: string, enabled = false, requestId: string | null = null) {
  if (!enabled) {
    const logged = await db.from("audit_log").insert({ org_id: orgId, actor_id: null,
      action: "retention_held_financial_review", entity: "organizations", entity_id: orgId });
    if (logged.error) throw new Error("RETENTION_HOLD_LOG_FAILED");
    return { status: "held", reason: reason === "retention" ? "RETENTION_REVIEW_REQUIRED" : "DELETION_REVIEW_REQUIRED" };
  }
  const started = await db.rpc("purge_practice_data", { p_org: orgId, p_reason: reason, p_request: requestId });
  if (started.error) {
    // Only fixed retention codes may reach the worker result; database details never do.
    const code = /^RETENTION_[A-Z_]+$/.test(started.error.message) ? started.error.message : "RETENTION_PURGE_FAILED";
    const log = await db.from("audit_log").insert({ org_id: orgId, action: code, entity: "retention" });
    if (log.error) throw new Error("RETENTION_HOLD_LOG_FAILED");
    return { status: "held", reason: code };
  }
  const row = await db.from("retention_purges").select("pending_paths,status").eq("id", started.data).single();
  if (row.error || !row.data) throw new Error("RETENTION_MANIFEST_FAILED");
  if (row.data.status === "completed") return { status: "completed" };
  const paths: unknown = row.data.pending_paths;
  if (!Array.isArray(paths) || paths.some(p => typeof p !== "string" || !p.startsWith(`${orgId}/`) || p.split("/").includes("..")))
    throw new Error("RETENTION_PATH_INVALID");
  const batch = paths.slice(0, 100) as string[];
  let failed = false;
  if (batch.length) {
    try { failed = !!(await db.storage.from("uploads").remove(batch)).error; }
    catch { failed = true; }
  }
  const finished = await db.rpc("retention_finish_batch", { p_purge: started.data, p_paths: failed ? [] : batch, p_failed: failed });
  if (finished.error) throw new Error("RETENTION_FINISH_FAILED");
  return { status: finished.data === "completed" ? "completed" : "pending" };
}

/** One bounded tick of the existing hourly job; pending storage work survives restarts. */
export async function processRetention(db: SupabaseClient, deletionsOnly = false, requestId: string | null = null) {
  const setting = await db.from("engine_settings").select("value").eq("key", "retention.purge_enabled").maybeSingle();
  if (setting.error) throw new Error("RETENTION_SETTING_FAILED");
  const result = { completed: 0, held: 0, pending: 0 };
  if (setting.data?.value !== true) {
    const requests = await db.from("deletion_requests").select("id,org_id").eq("status", "approved");
    if (requests.error) throw new Error("RETENTION_REQUESTS_FAILED");
    const due = deletionsOnly ? { data: [], error: null } : await db.rpc("retention_due");
    if (due.error) throw new Error("RETENTION_DUE_FAILED");
    const work = [...(requests.data ?? []).filter(r => !requestId || r.id === requestId).map(r => ({ org: r.org_id, reason: "deletion_request" })),
      ...((due.data ?? []) as string[]).map(org => ({ org, reason: "retention" }))];
    for (const r of work.slice(0, 5)) await purge(db, r.org, r.reason);
    result.held = work.length;
    return result;
  }
  const work = await db.rpc("retention_work", { p_deletions_only: deletionsOnly, p_request: requestId });
  if (work.error) throw new Error("RETENTION_WORK_FAILED");
  for (const r of (work.data ?? []).slice(0, 5) as { org_id: string; reason: string; request_id: string | null }[]) {
    const outcome = await purge(db, r.org_id, r.reason, true, r.request_id);
    if (outcome.status === "completed") result.completed++;
    else if (outcome.status === "pending") result.pending++;
    else result.held++;
  }
  return result;
}

export async function queueUploadReminders(db: SupabaseClient) {
  const now = Date.now();
  const orgs = await db
    .from("organizations")
    .select("id,created_at")
    .eq("is_internal", false)
    .lte("created_at", new Date(now - 2 * 864e5).toISOString());
  if (orgs.error || !orgs.data) throw new Error("REMINDER_ORGS_READ_FAILED");
  let reminders = 0;
  for (const o of orgs.data) {
    const files = await db
      .from("files")
      .select("id", { count: "exact", head: true })
      .eq("org_id", o.id);
    if (files.error || files.count == null) throw new Error("REMINDER_FILES_READ_FAILED");
    if (files.count > 0) continue;
    const age = now - Date.parse(o.created_at);
    if (!Number.isFinite(age) || age < 2 * 864e5) continue;
    // Catch up only the current milestone after downtime; never send both reminders together.
    const day = age >= 5 * 864e5 ? 5 : 2;
    const queued = await db.rpc("queue_email", {
      p_org: o.id,
      p_template: "reminder_upload",
      p_data: { path: "/app/upload" },
      p_dedupe: `reminder:${o.id}:${day}`,
    });
    if (queued.error) throw new Error("REMINDER_QUEUE_FAILED");
    reminders++;
  }
  return reminders;
}

export async function queueOverdueSupportReminders(db: SupabaseClient) {
  const { data, error } = await db.rpc("support_overdue_for_reminder");
  if (error) {
    if (error.code === "PGRST202") return { checked: 0, queued: 0, skipped: "not_installed" };
    console.error(JSON.stringify({ fn: "daily-jobs", step: "support_overdue_for_reminder", code: error.code }));
    return { checked: 0, queued: 0, error: error.code ?? "RPC_FAILED" };
  }
  const rows = (data ?? []) as {
    id: string;
    org_id: string;
    ticket_number: number;
    subject: string;
    due_at: string;
    recipient_email: string | null;
    timezone: string | null;
  }[];
  let queued = 0;
  for (const r of rows) {
    const to = r.recipient_email?.trim() || "info@revcontrolai.com";
    const ticketNumber = formatTicketNumber(r.ticket_number);
    const dueAt = formatTicketDue(r.due_at, r.timezone || "America/New_York");
    const q = await db.rpc("queue_email", {
      p_org: r.org_id,
      p_template: "support_ticket_overdue",
      p_data: {
        ticket_number: ticketNumber,
        ticket_subject: r.subject,
        due_at: dueAt,
      },
      p_dedupe: `support-overdue:${r.id}:${r.due_at}`,
      p_to: to,
    });
    if (q.error) continue;
    const marked = await db.rpc("support_mark_overdue_reminded", { p_ticket: r.id });
    if (!marked.error) queued++;
  }
  return { checked: rows.length, queued };
}

async function hourly(db: SupabaseClient) {
  const res: Record<string, unknown> = {};
  res.reminders = await queueUploadReminders(db);

  // 90-day re-audit reminders (PRD 19.2)
  const { data: due } = await db
    .from("audit_runs")
    .select("id,org_id,finished_at")
    .eq("tier", 2)
    .eq("status", "complete")
    .is("reaudit_reminded_at", null)
    .is("baseline_run_id", null)
    .lt("finished_at", ago(90 * 1440));
  let reauditCount = 0;
  for (const r of due ?? []) {
    const { error: qErr } = await db.rpc("queue_email", {
      p_org: r.org_id,
      p_template: "reaudit_due",
      p_data: { path: `/app/audits/${r.id}/report` },
      p_dedupe: `reaudit:${r.id}`,
    });
    if (qErr) continue;
    await db
      .from("audit_runs")
      .update({ reaudit_reminded_at: new Date().toISOString() })
      .eq("id", r.id);
    reauditCount++;
  }
  res.reaudit_reminders = reauditCount;

  // appeal deadline reminders: one count-only email per practice, 7 days ahead
  // Recovery: identified denial lines past the payer appeal deadline become Not pursued (with reason).
  const skipped = await db.rpc("recovery_skip_past_deadline");
  if (skipped.error)
    console.error(
      JSON.stringify({
        fn: "daily-jobs",
        step: "recovery_skip_past_deadline",
        code: skipped.error.code,
      }),
    );
  const { data: appealReminders } = await db.rpc("appeal_due_reminders");
  res.appeal_reminders = appealReminders ?? 0;

  // Suggested overturn rates (admin-approved before the engine reads them; flag-gated per practice).
  const overturn = await db.rpc("overturn_rates_compute");
  if (overturn.error)
    console.error(
      JSON.stringify({
        fn: "daily-jobs",
        step: "overturn_rates_compute",
        code: overturn.error.code,
      }),
    );
  else res.overturn_suggestions = overturn.data ?? 0;

  // V2 owns scoped alerts; keep unrelated legacy notices and pre-install fallback.
  const { runV2AlertChecks, verifyAuditChainDaily } = await import("./_shared/alerts.server");
  const { data: readiness, error: readinessError } = await db.rpc("admin_alert_v2_ready");
  const missing = readinessError?.code === "PGRST202";
  const installed = !readinessError && readiness === true;
  if (installed) res.v2_alerts = await runV2AlertChecks(db);
  else if (readinessError && !missing) res.v2_alerts = { ok: false };
  const { data: alerts } = await db.rpc("admin_alerts_for_job");
  const allowed = installed || (readinessError && !missing)
    ? (alerts ?? []).filter((a: { kind: string }) => ["staff_mfa_removal_blocked", "ai_model_retiring"].includes(a.kind))
    : alerts ?? [];
  const { data: admins } = await db.rpc("admin_emails");
  const day = new Date().toISOString().slice(0, 10);
  for (const a of allowed as { kind: string; message: string }[]) {
    for (const email of (admins ?? []) as string[]) {
      await db.rpc("queue_email", {
        p_org: "00000000-0000-0000-0000-000000000001",
        p_template: "admin_alert",
        p_data: {
          title: a.kind.replace(/_/g, " "),
          message: a.message,
          path: a.kind.startsWith("reference_") ? "/admin/reference" : "/admin",
        },
        p_dedupe: `alert:${a.kind}:${day}:${email}`,
        p_to: email,
      });
    }
  }
  res.alerts = allowed.length;

  // daily audit-log hash-chain verification (PRD 13.2)
  res.audit_chain = await verifyAuditChainDaily(db);
  // retention (PRD 13.3) + approved deletion requests
  const retentionDue = await db.rpc("retention_due");
  if (retentionDue.error) throw new Error("RETENTION_DUE_FAILED");
  res.retention_dry_run = await logRetentionDryRun(db, (retentionDue.data ?? []).length);
  res.retention = await processRetention(db);
  res.support_overdue_reminders = await queueOverdueSupportReminders(db);
  await call("send-email", {});
  return res;
}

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

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  let body: { action?: string; request_id?: string } = {};
  try {
    body = await req.json();
  } catch {
    /* empty body */
  }
  const db = createClient(url(), serviceKey(), { auth: { persistSession: false } });
  if (token !== serviceKey()) {
    const userDb = createClient(url(), Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: isAdmin } = await userDb.rpc("is_admin");
    if (!isAdmin || body.action !== "process_deletions") return json({ error: "Not allowed" }, 403);
    const step = await userDb.rpc("security_require_step_up");
    if (step.error) return json({ error: "Please verify your identity again." }, 403);
  }
  try {
    if (body.action === "frequent") {
      const [email, crm, conversions] = await Promise.all([
        call("send-email", {}),
        call("crm-sync", {}),
        sendConversions(db),
      ]);
      return json({ email, crm, conversions, resumed: await resumeRuns(db) });
    }
    if (body.action === "hourly") return json(await hourly(db));
    if (body.action === "resume") return json({ resumed: await resumeRuns(db) });
    if (body.action === "process_deletions") {
      if (body.request_id !== undefined && (typeof body.request_id !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.request_id)))
        return json({ error: "Invalid deletion request." }, 400);
      return json(await processRetention(db, true, body.request_id ?? null));
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("DAILY_JOB_FAILED");
    return json({ error: "Background task could not finish." }, 500);
  }
}

if (!Deno.env.get("DAILY_JOBS_TEST")) Deno.serve(handler);
