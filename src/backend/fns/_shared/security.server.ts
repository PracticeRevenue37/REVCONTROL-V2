import { createClient } from "@supabase/supabase-js";
import { requiresInternalMfa } from "@/lib/security-policy";

export const safeSecurityError = (status = 403) =>
  Response.json(
    { error: status === 429 ? "Please try again later." : "Please verify your identity again." },
    { status, headers: { "Cache-Control": "no-store" } },
  );
export async function securityHash(value: string) {
  const salt = process.env["SIGNUP_IP_SALT"];
  if (!salt) throw new Error("SECURITY_CONFIGURATION");
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${value}`));
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}
export function requestIp(request: Request) {
  // Production trusts only Cloudflare's overwritten connecting-IP header, never caller-supplied forwarding headers.
  return request.headers.get("cf-connecting-ip") ?? "unknown";
}
export function securityClient(token?: string) {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("SECURITY_CONFIGURATION");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}
export async function authenticatedSecurity(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const db = securityClient(token);
  const { data: user, error } = await db.auth.getUser(token);
  if (error || !user.user) return null;
  const [{ data: valid }, { data: claims }, { data: context }] = await Promise.all([
    db.rpc("security_session_valid"),
    db.auth.getClaims(token),
    db.rpc("my_context"),
  ]);
  const sessionId = claims?.claims?.session_id;
  if (!valid || typeof sessionId !== "string") return null;
  const ctx = context as {
    role?: string;
    org_id?: string;
    mfa_required?: boolean;
    is_test?: boolean;
  } | null;
  if (
    !ctx ||
    (requiresInternalMfa(ctx.role) && ctx.mfa_required !== false && claims?.claims?.aal !== "aal2")
  )
    return null;
  return { db, token, user: user.user, sessionId, ctx };
}
export async function takeRate(bucket: string, limit: number, window: number) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("security_take_rate", {
    p_bucket: bucket,
    p_limit: limit,
    p_window: window,
  });
  return !error && data === true;
}
export function formatUploadLimitMessage(retryAfterSeconds: number) {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Upload limit reached, try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}
export async function uploadRateLimitResponse(bucket: string, fallbackSeconds = 3600) {
  let retryAfter = fallbackSeconds;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("security_rate_buckets")
      .select("reset_at")
      .eq("bucket", bucket)
      .maybeSingle();
    const resetMs = data?.reset_at ? Date.parse(String(data.reset_at)) : Number.NaN;
    if (Number.isFinite(resetMs))
      retryAfter = Math.max(1, Math.ceil((resetMs - Date.now()) / 1000));
  } catch {
    /* fall back to window length */
  }
  return Response.json(
    {
      error: formatUploadLimitMessage(retryAfter),
      code: "HTTP_429",
      retry_after_seconds: retryAfter,
    },
    {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": String(retryAfter) },
    },
  );
}
export async function sensitiveServiceGuard(name: string, request: Request) {
  const protectedServices = [
    "billing",
    "plan-interest",
    "npi-lookup",
    "enterprise",
    "contracts",
    "claim-scrubber",
    "appeals",
    "connectors",
    "get-download-url",
    "manage-users",
    "parse-file",
    "chart-review",
    "audit-action",
    "start-audit",
    "tier2",
    "crm-sync",
    "baa-download",
    "email-test",
    "daily-jobs",
    "refresh-reference",
    "send-email",
    "run-audit",
    "audit-worker",
    "staging-data",
    "phi-rekey",
  ];
  if (!protectedServices.includes(name)) return null;
  // In-process scheduled work authenticates with the server-only service key.
  // Browser callers cannot obtain it; downstream handlers retain their own checks.
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const systemServices = [
    "billing",
    "connectors",
    "parse-file",
    "chart-review",
    "audit-action",
    "crm-sync",
    "daily-jobs",
    "refresh-reference",
    "send-email",
    "run-audit",
    "audit-worker",
  ];
  if (
    systemServices.includes(name) &&
    process.env["SUPABASE_SERVICE_ROLE_KEY"] &&
    token === process.env["SUPABASE_SERVICE_ROLE_KEY"]
  )
    return null;
  const auth = await authenticatedSecurity(request);
  if (!auth) return safeSecurityError(401);
  if (auth.ctx.role === "coder") {
    if (["contracts", "connectors", "crm-sync", "enterprise", "get-download-url", "manage-users", "tier2"].includes(name))
      return safeSecurityError(403);
    if (name === "audit-action" || name === "chart-review") {
      const body = await request.clone().json().catch(() => null);
      if (body?.action !== (name === "audit-action" ? "tier2_publish" : "get_note"))
        return safeSecurityError(403);
    }
  }
  if (name === "run-audit" || name === "audit-worker") return safeSecurityError(403);
  // Plan-gated services: checked against the admin feature grid (staff always pass inside plan_allows).
  const feature = (
    {
      contracts: "contracts",
      "claim-scrubber": "claim_scrubber",
      appeals: "appeals",
      connectors: "connections",
    } as Record<string, string>
  )[name];
  let ownTestLetter = false;
  if (name === "appeals" && ["practice_owner", "practice_member"].includes(auth.ctx.role ?? "") && auth.ctx.org_id) {
    const body = await request.clone().json().catch(() => null);
    if (["get_letter", "save_edit", "readiness", "download"].includes(body?.action)) {
      const gate = await auth.db.rpc("changes_0186_enabled", { p_org: auth.ctx.org_id });
      ownTestLetter = !gate.error && gate.data === true;
    }
  }
  if (feature && !ownTestLetter) {
    const { data: ok } = await auth.db.rpc("plan_allows", { p_feature: feature });
    if (ok !== true)
      return Response.json(
        { error: "This feature is not on your plan.", code: "PLAN_REQUIRED" },
        { status: 402, headers: { "Cache-Control": "no-store" } },
      );
  }
  if (
    ["email-test", "daily-jobs", "refresh-reference", "send-email", "staging-data"].includes(
      name,
    ) &&
    auth.ctx.role !== "admin"
  )
    return safeSecurityError(403);
  if (name === "baa-download" && !["admin", "practice_owner"].includes(auth.ctx.role ?? ""))
    return safeSecurityError(403);
  if (name === "start-audit" && auth.ctx.role !== "practice_owner") return safeSecurityError(403);
  if (name === "get-download-url" || name === "manage-users") {
    const { error } = await auth.db.rpc("security_require_step_up");
    if (error) return safeSecurityError();
  }
  if (name === "parse-file" && !(await takeRate(`parse:${auth.user.id}`, 60, 3600)))
    return uploadRateLimitResponse(`parse:${auth.user.id}`, 3600);
  return null;
}
