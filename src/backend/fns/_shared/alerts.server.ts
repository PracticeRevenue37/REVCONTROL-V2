// Admin alerts (PRD 18.3): email to every admin, plus Slack when SLACK_WEBHOOK_URL is set.
// At most one alert per type per day (sendAlert). Messages carry counts only — never PHI.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isProductionEnv, serverAppEnv } from "@/lib/app-env";

export const ALERT_KINDS = [
  "failed_audit_run",
  "queue_stale",
  "email_delivery_low",
  "failed_logins_account",
  "reference_overdue",
  "ai_errors",
  "audit_chain_broken",
  "sam_key_failed",
  "reference_reload_failed",
  "email_daily_limit_near",
  "tier2_review_paused",
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export type HealthSnapshot = {
  queue_waiting: number;
  queue_running: number;
  queue_stale: number;
  oldest_waiting_seconds: number;
  failed_jobs_1h: number;
  email_sent_24h: number;
  email_failed_24h: number;
  failed_login_peak_1h: number;
  reference_overdue: number;
  ai_errors_1h: number;
};

export const EMAIL_MIN_SAMPLE = 5;
// shortcut: assumes a regular Gmail account (~500/day); raise when the sender moves to its own domain.
export const EMAIL_DAILY_WARN = 400;
export function emailDeliveryRate(
  s: Pick<HealthSnapshot, "email_sent_24h" | "email_failed_24h">,
): number | null {
  const total = s.email_sent_24h + s.email_failed_24h;
  return total ? s.email_sent_24h / total : null;
}

/** Health alerts; engine failures and overdue references have separate publishers. */
export function evaluateAlerts(s: HealthSnapshot): { kind: AlertKind; message: string }[] {
  const out: { kind: AlertKind; message: string }[] = [];
  if (s.queue_stale > 0)
    out.push({
      kind: "queue_stale",
      message: `${s.queue_stale} audit job(s) have been waiting more than 15 minutes.`,
    });
  const rate = emailDeliveryRate(s);
  if (rate !== null && rate < 0.9 && s.email_sent_24h + s.email_failed_24h >= EMAIL_MIN_SAMPLE)
    out.push({
      kind: "email_delivery_low",
      message: `Email delivery was ${Math.round(rate * 100)}% in the last 24 hours (below 90%).`,
    });
  if (s.email_sent_24h >= EMAIL_DAILY_WARN)
    out.push({
      kind: "email_daily_limit_near",
      message: `${s.email_sent_24h} emails were sent in the last 24 hours (warning at ${EMAIL_DAILY_WARN}; Gmail allows about 500 a day).`,
    });
  if (s.failed_login_peak_1h >= 10)
    out.push({
      kind: "failed_logins_account",
      message: `One account had ${s.failed_login_peak_1h} failed sign-ins in the last hour.`,
    });
  if (s.ai_errors_1h > 0)
    out.push({
      kind: "ai_errors",
      message: `The AI service returned ${s.ai_errors_1h} error(s) in the last hour.`,
    });
  return out;
}

/** Count-only alert text for a SAM reload error code; null when no key action is needed. */
export function samKeyAlert(code: string | null): string | null {
  if (code === "SAM_KEY_REJECTED")
    return "SAM.gov rejected the API key. Renew the key at SAM.gov and replace SAM_API_KEY; the last loaded SAM list is still in use.";
  if (code === "SAM_KEY_MISSING")
    return "The SAM.gov API key is not set, so the daily SAM exclusions list cannot reload.";
  return null;
}

const TITLES: Record<AlertKind, string> = {
  failed_audit_run: "Failed audit run",
  queue_stale: "Audit queue delayed",
  email_delivery_low: "Email delivery below 90%",
  failed_logins_account: "Repeated failed sign-ins",
  reference_overdue: "Reference data overdue",
  ai_errors: "AI service errors",
  audit_chain_broken: "Audit log integrity check failed",
  sam_key_failed: "SAM.gov key needs attention",
  reference_reload_failed: "Exclusion list reload failed",
  email_daily_limit_near: "Email sending near daily limit",
  tier2_review_paused: "Chart review paused — AI unavailable",
};
const PATHS: Record<AlertKind, string> = {
  failed_audit_run: "/admin",
  queue_stale: "/admin",
  email_delivery_low: "/admin/settings",
  failed_logins_account: "/admin/security",
  reference_overdue: "/admin/reference",
  ai_errors: "/admin",
  audit_chain_broken: "/admin/audit-log",
  sam_key_failed: "/admin/reference",
  reference_reload_failed: "/admin/reference",
  email_daily_limit_near: "/admin/settings",
  tier2_review_paused: "/admin",
};

// Repeats of the same alert are grouped: at most one per kind (claim key) per UTC day.
export async function sendAlert(
  db: SupabaseClient,
  kind: AlertKind,
  message: string,
  key: string,
): Promise<"sent" | "throttled" | "failed"> {
  const day = new Date().toISOString().slice(0, 10);
  const claimKey = key.endsWith(day) ? key : `${key}:${day}`;
  const { data: seen } = await db
    .from("ops_alert_state")
    .select("kind")
    .eq("kind", claimKey)
    .maybeSingle();
  if (seen) return "throttled";
  const { data: claimed, error } = await db.rpc("claim_ops_alert", {
    p_kind: claimKey,
    p_detail: message,
  });
  if (error) return "failed";
  if (claimed !== true) return "throttled";
  const { data: admins } = await db.rpc("admin_emails");
  for (const email of (admins ?? []) as string[]) {
    await db.rpc("queue_email", {
      p_org: "00000000-0000-0000-0000-000000000001",
      p_template: "admin_alert",
      p_data: { title: TITLES[kind], message, path: PATHS[kind] },
      p_dedupe: `ops-alert:${claimKey}:${email}`,
      p_to: email,
    });
  }
  const hook = process.env["SLACK_WEBHOOK_URL"];
  if (hook && /^https:\/\/hooks\.slack\.com\//.test(hook)) {
    const prefix = isProductionEnv(serverAppEnv()) ? "" : `[${serverAppEnv().toUpperCase()}] `;
    await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `${prefix}REVCONTROL alert — ${TITLES[kind]}: ${message}` }),
    }).catch(() => null);
  }
  await db.from("audit_log").insert({ action: `ops:alert:${kind}`, entity: "ops" });
  return "sent";
}

export async function snapshot(db: SupabaseClient): Promise<HealthSnapshot | null> {
  const { data, error } = await db.rpc("ops_health_snapshot");
  return error ? null : (data as HealthSnapshot);
}

export const V2_ALERT_KINDS = [
  "reference_reload_failed", "reference_overdue", "crm_sync_failed", "new_exclusion_match",
  "exclusion_review", "qa_overdue", "deletion_request", "tier2_worker_inactive",
] as const;
type V2AlertKind = (typeof V2_ALERT_KINDS)[number];

async function publishV2Alert(db: SupabaseClient, kind: V2AlertKind) {
  const { data, error } = await db.rpc("publish_admin_alert_v2", { p_kind: kind });
  if (error) return "failed" as const;
  if (typeof data !== "string" || !data) return "throttled" as const;
  const hook = process.env["SLACK_WEBHOOK_URL"];
  if (hook && /^https:\/\/hooks\.slack\.com\//.test(hook)) {
    const prefix = isProductionEnv(serverAppEnv()) ? "" : `[${serverAppEnv().toUpperCase()}] `;
    await fetch(hook, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `${prefix}REVCONTROL alert — ${data}` }),
    }).catch(() => null);
  }
  return "sent" as const;
}

export async function sendReferenceFailure(db: SupabaseClient, dataset: string, legacyMessage: string) {
  const noted = await db.rpc("note_reference_alert_v2", { p_dataset: dataset });
  if (noted.error) {
    if (noted.error.code === "PGRST202")
      return sendAlert(db, "reference_reload_failed", legacyMessage, "reference_reload_failed");
    return "failed" as const;
  }
  return publishV2Alert(db, "reference_reload_failed");
}

export async function runV2AlertChecks(db: SupabaseClient) {
  const results: Partial<Record<V2AlertKind, "sent" | "throttled" | "failed">> = {};
  for (const kind of V2_ALERT_KINDS) results[kind] = await publishV2Alert(db, kind);
  return { ok: !Object.values(results).includes("failed"), results };
}

/** Health checks remain independent of the v2 publisher. */
export async function runAlertChecks(db: SupabaseClient) {
  const s = await snapshot(db);
  if (!s) return { ok: false, results: {} };
  const results: Record<string, string> = {};
  for (const a of evaluateAlerts(s))
    results[a.kind] = await sendAlert(db, a.kind, a.message, a.kind);
  if (s.reference_overdue > 0) {
    const readiness = await db.rpc("admin_alert_v2_ready");
    if (readiness.error?.code === "PGRST202" || readiness.data === false)
      results.reference_overdue = await sendAlert(db, "reference_overdue",
        `${s.reference_overdue} reference data set(s) are overdue for refresh.`, "reference_overdue");
  }
  // SAM.gov keys expire: alert (at most once a day) when the daily reload reports the key missing or rejected.
  const { data: sam } = await db
    .from("ref_datasets")
    .select("error")
    .eq("dataset", "sam")
    .maybeSingle();
  const samMsg = samKeyAlert(sam?.error ?? null);
  if (samMsg)
    results.sam_key_failed = await sendAlert(
      db,
      "sam_key_failed",
      samMsg,
      `sam_key_failed:${new Date().toISOString().slice(0, 10)}`,
    );
  return { ok: true, results };
}

/** Staging/development only: sends one test alert of the given type (own hourly slot, separate from real alerts). */
export async function sendTestAlert(db: SupabaseClient, kind: AlertKind) {
  if (isProductionEnv(serverAppEnv())) return "refused" as const;
  return sendAlert(
    db,
    kind,
    `Test alert from ${serverAppEnv()} — no action needed.`,
    `test_${kind}`,
  );
}

/**
 * Daily hash-chain verification of the append-only audit log (PRD 13.2).
 * Runs at most once per UTC day (claimed through ops_alert_state); alerts admins if the chain is broken.
 */
export async function verifyAuditChainDaily(
  db: SupabaseClient,
): Promise<"skipped" | "valid" | "broken" | "error"> {
  const day = new Date().toISOString().slice(0, 10);
  const { data: ran } = await db
    .from("ops_alert_state")
    .select("kind")
    .eq("kind", `audit_chain_verify:${day}`)
    .maybeSingle();
  if (ran) return "skipped";
  const { data: claimed, error } = await db.rpc("claim_ops_alert", {
    p_kind: `audit_chain_verify:${day}`,
    p_detail: "daily verification",
  });
  if (error || claimed !== true) return "skipped";
  const { data, error: vErr } = await db.rpc("verify_audit_integrity");
  if (vErr || !data) return "error";
  const r = data as { valid: boolean; checked: number; first_invalid_id?: number };
  // Record the outcome on today's marker so health checks can read it (counts only).
  await db
    .from("ops_alert_state")
    .update({ last_detail: r.valid ? `valid:${r.checked}` : `broken:${r.checked}:${r.first_invalid_id}` })
    .eq("kind", `audit_chain_verify:${day}`);
  if (r.valid) return "valid";
  await db.from("security_events").insert({ kind: "audit_chain_broken" });
  await sendAlert(
    db,
    "audit_chain_broken",
    `The audit log hash chain failed verification at entry ${r.first_invalid_id} after ${r.checked} valid entries.`,
    `audit_chain_broken:${day}`,
  );
  return "broken";
}
