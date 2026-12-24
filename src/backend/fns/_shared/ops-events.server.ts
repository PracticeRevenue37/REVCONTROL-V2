// Operational status events for the admin Control Center. Writes only a fixed action
// name and outcome to the audit log — never prompts, responses, PHI or error text.
import { createClient } from "@supabase/supabase-js";

export type OpsSource =
  "ai_chart_review" | "ai_narrative" | "cron_hourly" | "cron_leie" | "cron_sam" | "denial_counts";

export async function recordOp(source: OpsSource, ok: boolean, code?: string, runId?: string, build?: string) {
  try {
    const url = process.env.SUPABASE_URL,
      key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return;
    const db = createClient(url, key, { auth: { persistSession: false } });
    const safe = code && /^[A-Z0-9_]{1,40}$/.test(code) ? `:${code}` : "";
    // Build suffix: which code wrote the row. Matched by prefix only in admin-control, so the suffix is safe.
    const buildSuffix = build && /^[A-Za-z0-9._-]{1,40}$/.test(build) ? `:build:${build}` : "";
    await db.from("audit_log").insert({
      action: `ops:${source}:${ok ? "ok" : "failed"}${safe}${buildSuffix}`,
      entity: runId ? "audit_runs" : "ops",
      ...(/^[0-9a-f-]{36}$/i.test(runId ?? "") ? { entity_id: runId } : {}),
    });
  } catch {
    /* monitoring must never break the job it observes */
  }
}

/** Next run time for a "M * * * *" hourly cron schedule (UTC). */
export function nextHourly(minute: number, from = new Date()) {
  const d = new Date(from);
  d.setUTCSeconds(0, 0);
  if (d.getUTCMinutes() >= minute) d.setUTCHours(d.getUTCHours() + 1);
  d.setUTCMinutes(minute);
  return d.toISOString();
}
