// Admin alerts (PRD 18.3): email to every admin, plus Slack when SLACK_WEBHOOK_URL is set.
// One global rolling hourly slot per type; SQL claims, queues and logs atomically.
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
  "crm_sync_failed",
  "new_exclusion_match",
  "qa_overdue",
  "tier2_worker_inactive",
  "deletion_request",
  "staff_mfa_removal_blocked",
  "ai_model_retiring",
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

/** Pure rule set: which alert types fire for a snapshot, with a count-only message. */
export function evaluateAlerts(s: HealthSnapshot): { kind: AlertKind; message: string }[] {
  const out: { kind: AlertKind; message: string }[] = [];
  if (s.failed_jobs_1h > 0)
    out.push({
      kind: "failed_audit_run",
      message: `${s.failed_jobs_1h} audit engine job(s) failed in the last hour.`,
    });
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
  if (s.reference_overdue > 0)
    out.push({
      kind: "reference_overdue",
      message: `${s.reference_overdue} reference data set(s) are overdue for refresh.`,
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
  crm_sync_failed: "CRM synchronization failed",
  new_exclusion_match: "New possible exclusion matches",
  qa_overdue: "Chart review QA overdue",
  tier2_worker_inactive: "Chart review worker inactive",
  deletion_request: "Deletion requests awaiting review",
  staff_mfa_removal_blocked: "Staff MFA removal blocked",
  ai_model_retiring: "AI model needs replacement",
};
export function alertKind(value: string): AlertKind | null {
  const aliases: Record<string, AlertKind> = {
    failed_run: "failed_audit_run", reference_refresh: "reference_reload_failed",
    crm_failures: "crm_sync_failed", exclusion_review: "new_exclusion_match", qa_backlog: "qa_overdue",
  };
  return aliases[value] ?? ALERT_KINDS.find((kind) => kind === value) ?? null;
}

// Caller prose and issue keys deliberately never reach the publisher or Slack.
export async function sendAlert(
  db: SupabaseClient,
  kind: AlertKind,
  _message: string,
  _key: string,
  count = 1,
): Promise<"sent" | "throttled" | "failed"> {
  if (!Number.isSafeInteger(count) || count < 1) return "failed";
  const { data: claimed, error } = await db.rpc("publish_admin_alert", { p_kind: kind, p_count: count });
  if (error) return "failed";
  if (claimed !== true) return "throttled";
  const hook = process.env["SLACK_WEBHOOK_URL"];
  if (hook && /^https:\/\/hooks\.slack\.com\//.test(hook)) {
    const prefix = isProductionEnv(serverAppEnv()) ? "" : `[${serverAppEnv().toUpperCase()}] `;
    await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `${prefix}REVLENS alert — ${TITLES[kind]}: ${count} item(s).` }),
    }).catch(() => null);
  }
  return "sent";
}

/** Shared hourly reconciliation; no legacy queue_email path may bypass the type slot. */
export async function runAdminAlertChecks(db: SupabaseClient) {
  const current = await db.rpc("admin_alert_counts");
  if (current.error) return { ok: false, results: {} as Record<string, string> };
  const { data, error } = await db.rpc("admin_alerts_for_job");
  if (error) return { ok: false, results: {} as Record<string, string> };
  const results: Record<string, string> = {};
  const replaced = new Set(["failed_run", "failed_audit_run", "reference_refresh", "reference_reload_failed", "reference_overdue", "crm_failures", "crm_sync_failed", "exclusion_review", "new_exclusion_match", "qa_backlog", "qa_overdue", "tier2_worker_inactive"]);
  const rows = [...(current.data ?? []), ...(data ?? []).filter((row: {kind: string}) => !replaced.has(row.kind))] as { kind: string; count?: number }[];
  for (const row of rows) {
    const kind = alertKind(row.kind);
    if (kind) results[kind] = await sendAlert(db, kind, "", kind, row.count ?? 1);
  }
  return { ok: true, results };
}

export async function snapshot(db: SupabaseClient): Promise<HealthSnapshot | null> {
  const { data, error } = await db.rpc("ops_health_snapshot");
  return error ? null : (data as HealthSnapshot);
}

/** Runs every alert check; called by the hourly job. */
export async function runAlertChecks(db: SupabaseClient) {
  const s = await snapshot(db);
  if (!s) return { ok: false, results: {} };
  const results: Record<string, string> = {};
  const reconciled = await runAdminAlertChecks(db);
  if (!reconciled.ok) return reconciled;
  Object.assign(results, reconciled.results);
  for (const a of evaluateAlerts(s)) {
    // Failed jobs are not necessarily failed runs; these two types use the real detector.
    if (a.kind === "failed_audit_run" || a.kind === "reference_overdue") continue;
    results[a.kind] = await sendAlert(db, a.kind, a.message, a.kind);
  }
  // SAM.gov keys expire; this uses the same rolling hourly publisher.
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
