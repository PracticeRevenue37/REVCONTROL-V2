import {
  authenticatedSecurity,
  safeSecurityError,
  securityClient,
  securityHash,
  takeRate,
} from "./_shared/security.server";
import { isStaffRole, PENDING_SETUP_MS, RECOVERY_CODE_COUNT } from "@/lib/mfa-policy";

const RECENT_CHANGE_MS = 10 * 60_000;
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function key() {
  const v = process.env["PHI_KEY"];
  if (!v) throw new Error("SECURITY_CONFIGURATION");
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mfa-pending:${v}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encrypt(text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await key(),
      new TextEncoder().encode(text),
    ),
  );
  return `${b64(iv)}.${b64(ct)}`;
}
async function decrypt(s: string) {
  const [iv, ct] = s.split(".");
  if (!iv || !ct) throw new Error("MFA_PAYLOAD");
  return new TextDecoder().decode(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(), unb64(ct)),
  );
}

/** Signed-in user at any assurance level (staff mid-sign-in are aal1). */
async function anyLevelUser(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const db = securityClient(token);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  const [{ data: valid }, { data: claims }, { data: ctx }] = await Promise.all([
    db.rpc("security_session_valid"),
    db.auth.getClaims(token),
    db.rpc("my_context"),
  ]);
  if (!valid) return null;
  return {
    db,
    token,
    user: data.user,
    aal: claims?.claims?.aal as string | undefined,
    role: (ctx as { role?: string; org_id?: string } | null)?.role,
    orgId: (ctx as { org_id?: string } | null)?.org_id,
  };
}

async function verifyTotp(userId: string, token: string, code: unknown) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return false;
  const db = await admin();
  const { data } = await db.auth.admin.mfa.listFactors({ userId });
  const factor = data?.factors.find((f) => f.status === "verified" && f.factor_type === "totp");
  if (!factor) return false;
  const base = process.env["SUPABASE_URL"];
  const headers = {
    apikey: process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  const ch = await fetch(`${base}/auth/v1/factors/${factor.id}/challenge`, {
    method: "POST",
    headers,
    body: "{}",
  });
  const c = (await ch.json().catch(() => ({}))) as { id?: string };
  if (!ch.ok || !c.id) return false;
  const v = await fetch(`${base}/auth/v1/factors/${factor.id}/verify`, {
    method: "POST",
    headers,
    body: JSON.stringify({ challenge_id: c.id, code }),
  });
  return v.ok;
}

async function removeAllFactors(userId: string) {
  const db = await admin();
  const list = await db.auth.admin.mfa.listFactors({ userId });
  if (list.error) throw new Error("MFA_LIST");
  for (const f of list.data?.factors ?? []) {
    const d = await db.auth.admin.mfa.deleteFactor({ id: f.id, userId });
    if (d.error) throw new Error("MFA_DELETE");
  }
  const recovery = await db.from("mfa_recovery_codes").delete().eq("user_id", userId);
  if (recovery.error) throw new Error("MFA_CLEANUP");
  const pending = await db.from("mfa_pending_setups").delete().eq("user_id", userId);
  if (pending.error) throw new Error("MFA_CLEANUP");
}

function newCode() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint8Array(10));
  const s = Array.from(r, (n) => a[n % a.length]).join("");
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}
const normCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
const hashCode = (userId: string, c: string) => securityHash(`recovery:${userId}:${normCode(c)}`);

async function log(actor: string, action: string, entityId?: string, orgId?: string | null) {
  const db = await admin();
  await db
    .from("audit_log")
    .insert({
      actor_id: actor,
      action,
      entity: "mfa",
      entity_id: entityId ?? null,
      org_id: orgId ?? null,
    });
}
async function securityEmail(
  userId: string,
  template: string,
  orgId?: string | null,
  dedupe?: string,
) {
  const db = await admin();
  const { data } = await db.auth.admin.getUserById(userId);
  const email = data.user?.email;
  if (!email) return;
  await db.rpc("queue_email", {
    p_org: orgId ?? null,
    p_template: template,
    p_data: {},
    p_dedupe: dedupe ?? `${template}:${userId}:${Date.now()}`,
    p_to: email,
  } as never);
}

export async function handleMfa(request: Request) {
  try {
    const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const action = typeof b?.action === "string" ? b.action : "";
    const db = await admin();

    if (action === "admin_reset") {
      const auth = await authenticatedSecurity(request);
      if (!auth) return safeSecurityError(401);
      const { data: isAdmin } = await auth.db.rpc("is_admin");
      if (!isAdmin) return safeSecurityError(403);
      const { error: stepErr } = await auth.db.rpc("security_require_step_up");
      if (stepErr) return safeSecurityError();
      let target = typeof b?.user_id === "string" ? b.user_id : "";
      if (!target && typeof b?.email === "string") {
        const email = b.email.trim().toLowerCase();
        for (let page = 1; page <= 20 && !target; page++) {
          const { data: list } = await db.auth.admin.listUsers({ page, perPage: 200 });
          const hit = list?.users.find((x) => x.email?.toLowerCase() === email);
          if (hit) target = hit.id;
          if (!list || list.users.length < 200) break;
        }
      }
      if (!/^[0-9a-f-]{36}$/i.test(target)) return json({ error: "User not found" }, 400);
      if (target === auth.user.id)
        return json({ error: "You can't reset your own two-step sign-in" }, 400);
      const { data: prof } = await db
        .from("profiles")
        .select("org_id")
        .eq("id", target)
        .maybeSingle();
      if (!prof) return json({ error: "User not found" }, 404);
      // One-time approval (2 min) so the staff-MFA watcher treats this removal as approved.
      const approval = await db
        .from("mfa_reset_approvals" as never)
        .upsert({
          user_id: target,
          approved_by: auth.user.id,
          expires_at: new Date(Date.now() + 120_000).toISOString(),
        } as never);
      if (approval.error) return safeSecurityError(503);
      let cleanupFailed = false;
      try {
        await removeAllFactors(target);
        const state = await db
          .from("staff_mfa_state" as never)
          .upsert({
            user_id: target,
            had_verified: false,
            updated_at: new Date().toISOString(),
          } as never);
        if (state.error) throw new Error("MFA_STATE");
      } finally {
        // Cleanup must not replace a factor-reset failure with its own error.
        try {
          const cleared = await db
            .from("mfa_reset_approvals" as never)
            .delete()
            .eq("user_id", target);
          cleanupFailed = Boolean(cleared.error);
        } catch {
          cleanupFailed = true;
        }
      }
      if (cleanupFailed) throw new Error("MFA_APPROVAL");
      const { data: ended, error: endError } = await db.rpc(
        "mfa_end_all_sessions" as never,
        { p_user: target } as never,
      );
      if (endError) return safeSecurityError(503);
      await log(auth.user.id, "mfa_reset_by_admin", target, prof.org_id);
      await (
        await import("./_shared/observability.server")
      ).recordSecurityEvent("mfa_removed", { userId: target });
      await securityEmail(target, "mfa_disabled", prof.org_id);
      return json({ ok: true, sessions_ended: ended ?? 0 });
    }

    const me = await anyLevelUser(request);
    if (!me) return safeSecurityError(401);
    const uid = me.user.id;

    // Security notices: the caller's own verified session decides the account; the server
    // re-checks the change really happened, and a dedupe key keeps it to one email per change.
    if (action === "notify_enabled") {
      const { data: f } = await db.auth.admin.mfa.listFactors({ userId: uid });
      const fresh = f?.factors.find(
        (x) =>
          x.status === "verified" &&
          Date.now() - new Date(x.updated_at).getTime() < RECENT_CHANGE_MS,
      );
      if (!fresh) return json({ queued: false });
      await securityEmail(uid, "mfa_enabled", me.orgId, `mfa_enabled:${fresh.id}`);
      await (
        await import("./_shared/observability.server")
      ).recordSecurityEvent("mfa_added", { userId: uid });
      return json({ queued: true });
    }
    if (action === "notify_password_changed") {
      if (!(await takeRate(`pw-notice:${uid}`, 5, 3600))) return safeSecurityError(429);
      const changed = me.user.updated_at;
      if (!changed || Date.now() - new Date(changed).getTime() > RECENT_CHANGE_MS)
        return json({ queued: false });
      await securityEmail(uid, "password_changed", me.orgId, `password_changed:${uid}:${changed}`);
      await log(uid, "password_changed", uid, me.orgId);
      await (
        await import("./_shared/observability.server")
      ).recordSecurityEvent("password_changed", { userId: uid });
      return json({ queued: true });
    }
    if (action === "pending_get") {
      const { data } = await db
        .from("mfa_pending_setups")
        .select("factor_id, payload_enc, expires_at")
        .eq("user_id", uid)
        .maybeSingle();
      if (!data || new Date(data.expires_at).getTime() < Date.now()) return json({ setup: null });
      const { data: f } = await db.auth.admin.mfa.listFactors({ userId: uid });
      if (!f?.factors.some((x) => x.id === data.factor_id && x.status !== "verified"))
        return json({ setup: null });
      return json({ setup: JSON.parse(await decrypt(data.payload_enc)) });
    }
    if (action === "pending_save") {
      const s = b?.setup as { id?: string; qr?: string; secret?: string } | undefined;
      if (!s?.id || !s.qr || !s.secret || s.qr.length > 20000)
        return json({ error: "Invalid setup" }, 400);
      const { data: f } = await db.auth.admin.mfa.listFactors({ userId: uid });
      if (!f?.factors.some((x) => x.id === s.id && x.status !== "verified"))
        return json({ error: "Invalid setup" }, 400);
      const payload = await encrypt(JSON.stringify({ id: s.id, qr: s.qr, secret: s.secret }));
      await db
        .from("mfa_pending_setups")
        .upsert({
          user_id: uid,
          factor_id: s.id,
          payload_enc: payload,
          created_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + PENDING_SETUP_MS).toISOString(),
        });
      return json({ ok: true });
    }
    if (action === "pending_clear") {
      await db.from("mfa_pending_setups").delete().eq("user_id", uid);
      return json({ ok: true });
    }
    if (action === "recovery_count") {
      const { count } = await db
        .from("mfa_recovery_codes")
        .select("id", { count: "exact", head: true })
        .eq("user_id", uid)
        .is("used_at", null);
      return json({ remaining: count ?? 0 });
    }
    if (action === "recovery_generate") {
      if (!(await takeRate(`mfa-recovery-gen:${uid}`, 10, 3600))) return safeSecurityError(429);
      // Right after setup the session is aal2; regenerating later needs a current code.
      const ok = b?.code
        ? await verifyTotp(uid, me.token, b.code)
        : me.aal === "aal2" && b?.fresh === true;
      if (!ok) return json({ error: "That code didn't work." }, 403);
      const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newCode);
      await db.from("mfa_recovery_codes").delete().eq("user_id", uid);
      const rows = await Promise.all(
        codes.map(async (c) => ({ user_id: uid, code_hash: await hashCode(uid, c) })),
      );
      const { error } = await db.from("mfa_recovery_codes").insert(rows);
      if (error) return safeSecurityError(503);
      await log(uid, "mfa_recovery_codes_generated", uid, me.orgId);
      return json({ codes });
    }
    if (action === "recovery_use") {
      if (!(await takeRate(`mfa-recovery-use:${uid}`, 5, 900))) return safeSecurityError(429);
      const code = typeof b?.code === "string" ? b.code : "";
      if (normCode(code).length !== 10)
        return json({ error: "That recovery code didn't work." }, 403);
      const h = await hashCode(uid, code);
      const { data: used } = await db
        .from("mfa_recovery_codes")
        .update({ used_at: new Date().toISOString() })
        .eq("user_id", uid)
        .eq("code_hash", h)
        .is("used_at", null)
        .select("id");
      if (!used?.length) {
        await log(uid, "mfa_recovery_code_failed", uid, me.orgId);
        return json({ error: "That recovery code didn't work." }, 403);
      }
      // Remove the lost authenticator so the user sets up a new one (staff) or continues (practice).
      const db2 = await admin();
      const list = await db2.auth.admin.mfa.listFactors({ userId: uid });
      for (const f of list.data?.factors ?? [])
        await db2.auth.admin.mfa.deleteFactor({ id: f.id, userId: uid });
      await db2.from("mfa_pending_setups").delete().eq("user_id", uid);
      // Recovery-code use is an approved removal; staff must set up a new authenticator.
      await db2
        .from("staff_mfa_state" as never)
        .upsert({
          user_id: uid,
          had_verified: false,
          updated_at: new Date().toISOString(),
        } as never);
      await log(uid, "mfa_recovery_code_login", uid, me.orgId);
      await securityEmail(uid, "mfa_recovery_used", me.orgId);
      return json({ ok: true, setup_required: isStaffRole(me.role as never) });
    }
    if (action === "turn_off") {
      const { data: staffReq } = await me.db.rpc("staff_mfa_required" as never);
      if (isStaffRole(me.role as never) && staffReq !== false)
        return json(
          { error: "Two-step sign-in is required for staff accounts and can't be turned off." },
          403,
        );
      if (!(await takeRate(`mfa-off:${uid}`, 10, 900))) return safeSecurityError(429);
      if (!(await verifyTotp(uid, me.token, b?.code)))
        return json({ error: "That code didn't work." }, 403);
      await removeAllFactors(uid);
      await log(uid, "mfa_turned_off", uid, me.orgId);
      await (
        await import("./_shared/observability.server")
      ).recordSecurityEvent("mfa_removed", { userId: uid });
      await securityEmail(uid, "mfa_disabled", me.orgId);
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch {
    return safeSecurityError(503);
  }
}
