import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  STAFF_MFA_REQUIRED,
  percentage,
  type ControlData,
  type EventRow,
} from "@/lib/admin/control-center";
import { isProductionEnv, serverAppEnv } from "@/lib/app-env";
import { aiConnectionMessage, aiSummaryTestMessage } from "@/lib/ai-connection";
import {
  recordedAiMetrics,
  recordedAuditCosts,
  type CostRun,
  type CostEncounter,
  type CostReview,
  type CostSession,
  type CostSetting,
} from "@/lib/ai-metrics";
import { terminalReloadEvents, type ReferenceReloadOutcome } from "@/lib/reference-outcomes";
const serverAppEnvIsTest = () => !isProductionEnv(serverAppEnv());

function response(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
type EventSource = {
  created_at?: string;
  finished_at?: string | null;
  started_at?: string;
  error_code?: string | null;
  error?: string | null;
};
type StatusRow = { id: string; status: string };
async function rows<T>(
  db: SupabaseClient,
  table: string,
  columns: string,
  sinceColumn?: string,
  since?: string,
  filter?: { column: string; values: string[] },
) {
  const result: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    let q = db
      .from(table)
      .select(columns)
      .order("id")
      .range(offset, offset + 999);
    if (sinceColumn && since) q = q.gte(sinceColumn, since);
    if (filter) q = q.in(filter.column, filter.values);
    const { data, error } = await q;
    if (error) throw new Error("DATA_UNAVAILABLE");
    const page = data as unknown as T[];
    result.push(...page);
    if (page.length < 1000) return result;
  }
}
export async function handleAdminControl(req: Request) {
  if (req.method !== "POST") return response({ error: "POST required" }, 405);
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response({ error: "Admin monitoring unavailable" }, 503);
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || token === key) return response({ error: "Sign in required" }, 401);
  const db = createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: user, error: userError } = await db.auth.getUser(token);
  if (userError || !user.user) return response({ error: "Sign in required" }, 401);
  const { data: claims, error: claimsError } = await db.auth.getClaims(token);
  const { data: admin, error: roleError } = await db.rpc("is_admin");
  if (roleError || !admin) return response({ error: "Admin only" }, 403);
  const { data: staffReq } = await db.rpc("staff_mfa_required" as never);
  if (STAFF_MFA_REQUIRED && staffReq !== false && (claimsError || claims?.claims.aal !== "aal2"))
    return response({ error: "Authenticator verification required", code: "MFA_REQUIRED" }, 403);
  let body: { action?: string; code?: string; kind?: string };
  try {
    body = await req.json();
  } catch {
    return response({ error: "Invalid request" }, 400);
  }
  if (body.action === "ai_test") {
    const session = await db.rpc("security_session_valid");
    if (session.error || session.data !== true)
      return response({ error: "Sign in again before testing the connection." }, 401);
    const flag = await db.rpc("feature_enabled", { p_flag: "ai_connection_test" });
    if (flag.error || flag.data !== true)
      return response(
        {
          error:
            "Connection testing is off. Enable AI connection test in Product switches after approval.",
        },
        403,
      );
  }
  if (body.action === "integrations") {
    // Read-only status; never returns key values or any part of them.
    const { checkTurnstileSecret } = await import("@/lib/turnstile.server");
    const { turnstileSiteKey, usesTestKeys } = await import("@/lib/turnstile-keys");
    const secret = await checkTurnstileSecret();
    const prodSiteKey = !!process.env.TURNSTILE_SITE_KEY;
    const { data: sam } = await db
      .from("ref_datasets")
      .select("version,loaded_at,status,error")
      .eq("dataset", "sam")
      .maybeSingle();
    const fresh = !!sam?.loaded_at && Date.now() - new Date(sam.loaded_at).getTime() < 2 * 86400000;
    return response({
      turnstile: {
        secret,
        site_key: prodSiteKey ? "set" : "missing",
        preview_test_keys: usesTestKeys(),
      },
      sam: {
        key: process.env.SAM_API_KEY ? "set" : "missing",
        status: sam?.status ?? "never",
        error: sam?.error ?? null,
        version: sam?.version ?? null,
        loaded_at: sam?.loaded_at ?? null,
        fresh,
      },
    });
  }
  if (body.action && body.action !== "metrics") {
    if (
      ![
        "hourly",
        "sam",
        "emails",
        "integrity",
        "retry",
        "reference",
        "pause",
        "test_alert",
        "test_error",
        "ai_test",
      ].includes(body.action)
    )
      return response({ error: "Action not connected" }, 400);
    if (!/^\d{6}$/.test(body.code ?? ""))
      return response({ error: "Enter your current authenticator code" }, 400);
    // Fresh step-up is verified by Auth on the server for every action. No client proof is trusted.
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) return response({ error: "Action service unavailable" }, 503);
    const privileged = createClient(url, serviceKey, { auth: { persistSession: false } });
    const factors = await privileged.auth.admin.mfa.listFactors({ userId: user.user.id });
    if (factors.error) return response({ error: "Authenticator service unavailable" }, 503);
    const factor = factors.data.factors.find(
      (f) => f.status === "verified" && f.factor_type === "totp",
    );
    if (!factor) return response({ error: "Verified authenticator required" }, 403);
    const authHeaders = {
      apikey: key,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    const ch = await fetch(`${url}/auth/v1/factors/${factor.id}/challenge`, {
      method: "POST",
      headers: authHeaders,
      body: "{}",
    });
    const challenge = (await ch.json()) as { id?: string };
    if (!ch.ok || !challenge.id) return response({ error: "Reauthentication failed" }, 403);
    const verified = await fetch(`${url}/auth/v1/factors/${factor.id}/verify`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ challenge_id: challenge.id, code: body.code }),
    });
    if (!verified.ok) return response({ error: "Authenticator code was not accepted" }, 403);
    const logged = await privileged.from("audit_log").insert({
      actor_id: user.user.id,
      action: `admin_control_requested:${body.action}`,
      entity: "admin_control",
    });
    if (logged.error) return response({ error: "Audit log unavailable; action cancelled" }, 503);
    try {
      if (body.action === "ai_test") {
        const { aiPreflight, aiSummaryProbe } = await import("./chart-review.server");
        const { activePrompt } = await import("./_shared/ai-models");
        const prompt = await activePrompt(privileged, "narrative");
        const result = await aiPreflight(fetch, prompt?.model ?? null);
        // Summary format check only after the ping passes, so a bad key costs one call, not two.
        const summary = result.ok
          ? await aiSummaryProbe(fetch, prompt?.model ?? null, prompt?.body)
          : null;
        // Not an ops/preflight-success event: this cannot clear review back-off or health gates.
        const written = await privileged.from("audit_log").insert({
          actor_id: user.user.id,
          action: `admin_ai_connection_test:${result.code}`,
          entity: "admin_control",
        });
        if (written.error)
          return response(
            { error: "Test finished but result logging failed. Check the audit log." },
            503,
          );
        if (summary) {
          // Separate prefix: never counted as a narrative outcome or health signal.
          const sw = await privileged.from("audit_log").insert({
            actor_id: user.user.id,
            action: `admin_ai_summary_test:${summary.code}`,
            entity: "admin_control",
          });
          if (sw.error)
            return response(
              { error: "Test finished but result logging failed. Check the audit log." },
              503,
            );
        }
        return response({
          ...result,
          message: aiConnectionMessage(result.code),
          summary: summary && { ...summary, message: aiSummaryTestMessage(summary.code) },
        });
      }
      if (body.action === "integrity") {
        const checked = await privileged.rpc("verify_audit_integrity");
        if (checked.error) return response({ error: "Integrity verification unavailable." }, 503);
        const valid = (checked.data as { valid?: boolean } | null)?.valid === true;
        await privileged.from("audit_log").insert({
          actor_id: user.user.id,
          action: valid ? "audit_integrity_passed" : "audit_integrity_failed",
          entity: "audit_log",
        });
        return response(
          {
            ok: valid,
            message: valid ? "Audit log integrity verified." : "Audit log integrity check failed.",
          },
          valid ? 200 : 409,
        );
      }
      if (body.action === "test_error") {
        const obs = await import("./_shared/observability.server");
        if (!obs.sentryConfigured())
          return response({ error: "Error tracking is not connected (SENTRY_DSN not set)." }, 503);
        const r = await obs.captureError(
          obs.errorReport(new Error("REVCONTROL forced test error"), "server", {
            kind: "forced_test",
          }),
        );
        await privileged.from("audit_log").insert({
          actor_id: user.user.id,
          action: `admin_control_${r.sent ? "completed" : "failed"}:test_error`,
          entity: "admin_control",
        });
        return response(
          {
            ok: r.sent,
            message: r.sent
              ? `Test error sent to Sentry (event ${r.eventId}).`
              : "Sentry did not accept the test error.",
          },
          r.sent ? 200 : 503,
        );
      }
      if (body.action === "test_alert") {
        const { ALERT_KINDS, sendTestAlert } = await import("./_shared/alerts.server");
        const kind = ALERT_KINDS.find((k) => k === body.kind);
        if (!kind) return response({ error: "Unknown alert type" }, 400);
        const r = await sendTestAlert(privileged, kind);
        if (r === "sent") {
          const { runFunction } = await import("./registry.server");
          await runFunction(
            "send-email",
            new Request("http://internal/admin-action", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${serviceKey}`,
                "Content-Type": "application/json",
              },
              body: "{}",
            }),
          );
        }
        await privileged.from("audit_log").insert({
          actor_id: user.user.id,
          action: `admin_control_${r === "sent" ? "completed" : "failed"}:test_alert:${kind}`,
          entity: "admin_control",
        });
        const msg = {
          sent: "Test alert sent to admins.",
          throttled: "A test alert of this type was already sent in the last hour.",
          refused: "Test alerts are only available on staging and development.",
          failed: "Test alert could not be sent.",
        }[r];
        return response(
          { ok: r === "sent", message: msg },
          r === "sent" ? 200 : r === "refused" ? 403 : 409,
        );
      }
      if (body.action === "pause") {
        const cur = await privileged
          .from("engine_settings")
          .select("value")
          .eq("key", "assistant.paused")
          .maybeSingle();
        if (cur.error) return response({ error: "Chat setting unavailable." }, 503);
        const paused = cur.data?.value !== true;
        const saved = await privileged.from("engine_settings").upsert(
          {
            key: "assistant.paused",
            value: paused,
            description: "Audit Guide chat paused from the admin Control Center",
            updated_by: user.user.id,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "key" },
        );
        await privileged.from("audit_log").insert({
          actor_id: user.user.id,
          action: `admin_control_${saved.error ? "failed" : "completed"}:${paused ? "pause_chat" : "resume_chat"}`,
          entity: "admin_control",
        });
        if (saved.error) return response({ error: "Chat setting could not be saved." }, 503);
        return response({
          ok: true,
          message: paused
            ? "Audit Guide chat paused. Audit log updated."
            : "Audit Guide chat resumed. Audit log updated.",
        });
      }
      if (body.action === "sam") {
        const res = await fetch(new URL("/api/public/cron/daily-sam", req.url), {
          method: "POST",
          headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
          body: "{}",
        });
        await privileged.from("audit_log").insert({
          actor_id: user.user.id,
          action: `admin_control_${res.ok ? "completed" : "failed"}:sam`,
          entity: "admin_control",
        });
        return response(
          {
            ok: res.ok,
            message: res.ok
              ? "SAM.gov exclusion list is up to date. Audit log updated."
              : "SAM.gov reload failed. Audit log updated.",
          },
          res.ok ? 200 : 503,
        );
      }
      if (body.action === "reference") {
        const res = await fetch(new URL("/api/public/cron/monthly-leie", req.url), {
          method: "POST",
          headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
          body: "{}",
        });
        await privileged.from("audit_log").insert({
          actor_id: user.user.id,
          action: `admin_control_${res.ok ? "completed" : "failed"}:reference`,
          entity: "admin_control",
        });
        return response(
          {
            ok: res.ok,
            message: res.ok
              ? "OIG exclusion reload started; it finishes in the background within about 10 minutes. Audit log updated."
              : "Reference reload failed. Audit log updated.",
          },
          res.ok ? 200 : 503,
        );
      }
      const { runFunction } = await import("./registry.server");
      const name = body.action === "emails" ? "send-email" : "daily-jobs";
      const action = body.action === "retry" ? "resume" : "hourly";
      const result = await runFunction(
        name,
        new Request("http://internal/admin-action", {
          method: "POST",
          headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
          body: JSON.stringify(body.action === "emails" ? {} : { action }),
        }),
      );
      const outcome = result.ok ? "completed" : "failed";
      const written = await privileged.from("audit_log").insert({
        actor_id: user.user.id,
        action: `admin_control_${outcome}:${body.action}`,
        entity: "admin_control",
      });
      if (written.error)
        return response({ error: "Action finished but result logging failed" }, 503);
      return response(
        {
          ok: result.ok,
          message: result.ok
            ? "Action completed. Audit log updated."
            : "Action failed. Audit log updated.",
        },
        result.ok ? 200 : 503,
      );
    } catch {
      await privileged.from("audit_log").insert({
        actor_id: user.user.id,
        action: `admin_control_failed:${body.action}`,
        entity: "admin_control",
      });
      return response({ error: "Action failed. Check the audit log." }, 503);
    }
  }
  const now = new Date(),
    since = new Date(now.getTime() - 30 * 864e5).toISOString(),
    day = new Date(now.getTime() - 864e5).toISOString();
  const unavailable: string[] = [];
  async function safe<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
    try {
      return await fn();
    } catch {
      unavailable.push(name);
      return null;
    }
  }
  const opsDb = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
    : null;
  const [
    runs,
    files,
    reviews,
    emails,
    tickets,
    users,
    refs,
    engine,
    ops,
    paused,
    secEvents,
    locked,
    health,
    leieReloads,
  ] = await Promise.all([
    safe("Audit runs", () =>
      rows<CostRun & { created_at: string }>(
        db,
        "audit_runs",
        "id,tier,status,created_at,finished_at",
        "created_at",
        since,
      ),
    ),
    safe("Uploads", () =>
      rows<StatusRow & { detected_type: string | null; created_at: string }>(
        db,
        "files",
        "id,status,detected_type,created_at",
        "created_at",
        since,
      ),
    ),
    safe("Chart review", () =>
      rows<{ id: string; valid: boolean | null; created_at: string; latency_ms: number | null }>(
        db,
        "ai_reviews",
        "id,valid,created_at,latency_ms",
        "created_at",
        since,
      ),
    ),
    safe("Email delivery", () =>
      rows<StatusRow & { error: string | null; created_at: string; sent_at: string | null }>(
        db,
        "email_outbox",
        "id,status,error,created_at,sent_at",
        "created_at",
        since,
      ),
    ),
    safe("Support", () => rows<StatusRow>(db, "support_tickets", "id,status")),
    safe("Users and MFA", async () => {
      // Same source as Admin > Users (verified authenticator factors); only role/MFA counts leave this handler.
      const { data, error } = await db.rpc("admin_mfa_summary");
      if (error) throw error;
      return (data ?? []) as {
        role: string;
        mfa_enrolled: boolean;
        last_sign_in_at: string | null;
      }[];
    }),
    safe("Reference reload", async () => {
      const { data, error } = await db.from("ref_datasets").select("dataset,status,loaded_at");
      if (error) throw error;
      return data ?? [];
    }),
    safe("Engine jobs", () =>
      rows<
        StatusRow & { started_at: string; finished_at: string | null; error_code: string | null }
      >(db, "engine_jobs", "id,status,started_at,finished_at,error_code", "started_at", since),
    ),
    safe("Service monitoring", async () => {
      if (!opsDb) throw new Error("DATA_UNAVAILABLE");
      const { data, error } = await opsDb
        .from("audit_log")
        .select("action,at")
        .or(
          "action.like.ops:%,action.like.admin_ai_connection_test:%,action.like.admin_control_completed:hourly,action.like.admin_control_failed:hourly",
        )
        .gte("at", since)
        .order("at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return (data ?? []) as { action: string; at: string }[];
    }),
    safe("Chat setting", async () => {
      if (!opsDb) throw new Error("DATA_UNAVAILABLE");
      const { data, error } = await opsDb
        .from("engine_settings")
        .select("value")
        .eq("key", "assistant.paused")
        .maybeSingle();
      if (error) throw error;
      return data?.value === true;
    }),
    safe("Security events", () =>
      rows<{ id: string; kind: string; email_hash: string | null; created_at: string }>(
        db,
        "security_events",
        "id,kind,email_hash,created_at",
        "created_at",
        since,
      ),
    ),
    safe("Locked accounts", async () => {
      if (!opsDb) throw new Error("DATA_UNAVAILABLE");
      const { count, error } = await opsDb
        .from("security_login_state")
        .select("email_hash", { count: "exact", head: true })
        .gt("locked_until", now.toISOString());
      if (error) throw error;
      return count ?? 0;
    }),
    safe("Service health", async () => (await import("./_shared/health.server")).checkHealth()),
    safe("OIG reload outcomes", () =>
      rows<ReferenceReloadOutcome>(
        db,
        "ref_reload_runs",
        "id,dataset,status,started_at,finished_at,error_code",
        "started_at",
        since,
      ).then((data) =>
        data.filter(
          (row) => (row as ReferenceReloadOutcome & { dataset: string }).dataset === "leie",
        ),
      ),
    ),
  ]);
  const auditCosts = await safe("Audit cost measurements", async () => {
    if (!runs) throw new Error("DATA_UNAVAILABLE");
    const cohort = runs.filter((r) => r.tier === 2 && r.status === "complete" && r.finished_at);
    async function linked<T>(table: string, columns: string, column: string, ids: string[]) {
      const result: T[] = [];
      for (let offset = 0; offset < ids.length; offset += 100)
        result.push(
          ...(await rows<T>(db, table, columns, undefined, undefined, {
            column,
            values: ids.slice(offset, offset + 100),
          })),
        );
      return result;
    }
    const encounters = await linked<CostEncounter>(
      "sample_encounters",
      "id,run_id,review_status",
      "run_id",
      cohort.map((r) => r.id),
    );
    const ids = encounters.map((e) => e.id);
    const [usage, timing, pricing] = await Promise.all([
      linked<CostReview>(
        "ai_reviews",
        "id,sample_encounter_id,input_tokens,output_tokens",
        "sample_encounter_id",
        ids,
      ),
      linked<CostSession>(
        "qa_review_sessions",
        "id,encounter_id,active_seconds,completed_at",
        "encounter_id",
        ids,
      ),
      db
        .from("engine_settings")
        .select("key,value")
        .in("key", [
          "cost.token_price_input_per_mtok",
          "cost.token_price_output_per_mtok",
          "cost.coder_cost_per_minute",
        ]),
    ]);
    if (pricing.error) throw new Error("DATA_UNAVAILABLE");
    return recordedAuditCosts(
      cohort,
      encounters,
      usage,
      timing,
      (pricing.data ?? []) as CostSetting[],
    );
  });
  const security: ControlData["security"] = secEvents
    ? (() => {
        const recent = secEvents.filter((e) => e.created_at >= day);
        const perHour = new Map<string, number>();
        for (const e of recent)
          if (e.kind === "login_failed" && e.email_hash) {
            const k = `${e.email_hash}:${e.created_at.slice(0, 13)}`;
            perHour.set(k, (perHour.get(k) ?? 0) + 1);
          }
        const bursts = new Set(
          [...perHour].filter(([, n]) => n >= 10).map(([k]) => k.split(":")[0]),
        ).size;
        const flagged = recent.filter(
          (e) => e.kind === "staff_mfa_removal_blocked" || e.kind.startsWith("disclosure_blocked"),
        ).length;
        return {
          failed24h: recent.filter((e) => e.kind === "login_failed").length,
          suspicious: bursts + flagged,
          locked: locked ?? null,
          logins: secEvents
            .filter((e) => e.kind === "login_success" || e.kind === "login_failed")
            .map((e) => ({ at: e.created_at, ok: e.kind === "login_success" })),
          failedEvents: secEvents
            .filter((e) => e.kind === "login_failed")
            .map((e) => ({ at: e.created_at, ok: false })),
          lockEvents: secEvents
            .filter((e) => e.kind === "account_locked")
            .map((e) => ({ at: e.created_at, ok: false })),
        };
      })()
    : null;
  const fixedCodes = new Set([
    "EMAIL_NOT_CONFIGURED",
    "EMAIL_REJECTED",
    "EMAIL_PROVIDER_UNAVAILABLE",
    "EMAIL_FAILED",
    "DEPENDENCY_UNAVAILABLE",
    "INTERNAL",
    "OPERATION_FAILED",
    "SUMMARY_TRUNCATED",
    "SUMMARY_EXTRA_TEXT",
    "SUMMARY_FIELDS_INVALID",
    "SUMMARY_NO_TOOL",
  ]);
  const events = <T extends EventSource>(
    data: T[] | null,
    ok: (r: T) => boolean,
  ): EventRow[] | null =>
    data?.map((r) => ({
      at: (r.created_at ?? r.finished_at ?? r.started_at) as string,
      ok: ok(r),
      code: fixedCodes.has((r.error_code ?? r.error) as string)
        ? ((r.error_code ?? r.error) as string)
        : "OPERATION_FAILED",
    })) ?? null;
  const terminalRuns = runs?.filter((r) => ["complete", "failed"].includes(r.status)) ?? null;
  const audits = events(terminalRuns, (r) => r.status === "complete");
  const reviewEvents = events(
    reviews?.filter((r) => typeof r.valid === "boolean") ?? null,
    (r) => r.valid as boolean,
  );
  const parseEvents = events(
    files?.filter((r) => ["parsed", "ready", "failed", "error"].includes(r.status)) ?? null,
    (r) => ["parsed", "ready"].includes(r.status),
  );
  const emailEvents = events(
    emails?.filter((r) => ["sent", "failed"].includes(r.status)) ?? null,
    (r) => r.status === "sent",
  );
  const rate = (e: EventRow[] | null) =>
    e ? percentage(e.filter((r) => r.ok).length, e.length) : null;
  const opsEvents = (match: (a: string) => boolean): EventRow[] | null =>
    ops
      ? ops
          .filter((o) => match(o.action))
          .map((o) => ({
            at: o.at,
            ok: o.action.includes(":ok") || o.action.startsWith("admin_control_completed"),
            code:
              o.action.includes(":failed") || o.action.startsWith("admin_control_failed")
                ? "OPERATION_FAILED"
                : undefined,
          }))
      : null;
  const { aiOutcome } = await import("@/lib/ai-connection");
  const aiEvents =
    ops?.flatMap((row) => {
      const outcome = aiOutcome(row);
      return outcome ? [outcome] : [];
    }) ?? null;
  const jobEvents = opsEvents((a) => a.startsWith("ops:cron_hourly") || a.endsWith(":hourly"));
  const leieEvents = leieReloads ? terminalReloadEvents(leieReloads) : null;
  const aiConfigured = !!process.env.ANTHROPIC_API_KEY;
  const lastOk = (e: EventRow[] | null) => e?.find((r) => r.ok)?.at ?? null;
  const ai: ControlData["ai"] = {
    configured: aiConfigured,
    events: aiEvents,
    lastSuccess: lastOk(aiEvents),
    lastError: aiEvents?.find((r) => !r.ok)?.at ?? null,
    status: health?.aiStatus ?? "unavailable",
  };
  const jobs: ControlData["jobs"] = {
    events: jobEvents,
    lastRun: jobEvents?.[0]?.at ?? null,
    lastOk: jobEvents?.[0]?.ok ?? null,
    lastSuccess: lastOk(jobEvents),
    nextRun: (await import("./_shared/ops-events.server")).nextHourly(17),
    schedule: "Every hour at :17 UTC",
  };
  const hasService = !!process.env.SUPABASE_SERVICE_ROLE_KEY;
  const data: ControlData = {
    ai,
    jobs,
    chatPaused: paused,
    actions: {
      hourly: hasService,
      emails: hasService,
      integrity: hasService,
      retry: hasService,
      reference: hasService,
      pause: hasService && paused !== null,
      test_error: hasService && !!process.env.SENTRY_DSN,
      test_alert: hasService && serverAppEnvIsTest(),
    },
    generatedAt: now.toISOString(),
    auditRate: rate(audits),
    aiRate: null,
    support: tickets
      ? {
          open: tickets.filter((r) => r.status !== "resolved").length,
          waiting: tickets.filter((r) => r.status === "open").length,
        }
      : null,
    users: users
      ? {
          total: users.length,
          enabled: users.filter((u) => u.mfa_enrolled).length,
          active: users.filter((u) => u.last_sign_in_at && u.last_sign_in_at >= day).length,
          roles: ["practice_owner", "practice_member", "coder", "sales", "admin"].map((role) => ({
            role,
            count: users.filter((u) => u.role === role).length,
            withoutMfa: users.filter((u) => u.role === role && !u.mfa_enrolled).length,
          })),
        }
      : null,
    uploads: files?.map((r) => ({ at: r.created_at, type: r.detected_type ?? "unknown" })) ?? null,
    audits,
    services: [
      { label: "Parser", rate: rate(parseEvents), events: parseEvents },
      {
        label: "Audit engine",
        rate: rate(
          events(
            engine?.filter((r) => ["done", "failed"].includes(r.status)) ?? null,
            (r) => r.status === "done",
          ),
        ),
        events: audits,
      },
      { label: "Direct AI", rate: rate(aiEvents), events: aiEvents },
      { label: "Email delivery", rate: rate(emailEvents), events: emailEvents },
      { label: "OIG reload", rate: rate(leieEvents), events: leieEvents },
      { label: "Tier 2 review", rate: rate(reviewEvents), events: reviewEvents },
    ],
    reference:
      refs?.map((r) => ({ dataset: r.dataset, status: r.status, loadedAt: r.loaded_at })) ?? null,
    security,
    health,
    aiMetrics: recordedAiMetrics(
      reviews?.map((row) => ({ valid: row.valid === true, latency_ms: row.latency_ms })) ?? null,
    ),
    auditCosts,
    unavailable: [
      ...unavailable,
      "Storage error history",
      ...(health?.checks && !process.env.SENTRY_DSN ? ["Error tracking (SENTRY_DSN not set)"] : []),
    ],
  };
  return response(data);
}
