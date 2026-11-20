// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: manage-users                     (PRD 3, 12.2 Settings, 12.3 /admin/users)
//
//   { action: "invite_member", email, role }             practice owner invites a teammate
//        -> invitation (only a hash of the token is stored) + email with the accept link
//   { action: "invite_staff", email, full_name, role }   admin adds a coder / sales / admin user
//   { action: "disable_staff", user_id }                 admin blocks an internal login
//
// Roles are never taken from sign-up metadata; they come from the invitation row or
// from this function (service role). Secrets: APP_BASE_URL (links in emails).
// =====================================================================
import { createClient } from "@supabase/supabase-js";

const INTERNAL_ORG = "00000000-0000-0000-0000-000000000001";
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) =>
  toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
const validEmail = (e: unknown): e is string =>
  typeof e === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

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
  const url = Deno.env.get("SUPABASE_URL")!;
  const base = (Deno.env.get("APP_BASE_URL") ?? req.headers.get("origin") ?? "").replace(/\/$/, "");
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: u } = await userDb.auth.getUser(token);
  if (!u?.user) return json({ error: "Not signed in" }, 401);
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  let body: {
    action?: string;
    email?: unknown;
    role: string;
    full_name?: string | null;
    user_id: string;
    active?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid body" }, 400);
  }

  try {
    if (body.action === "invite_member" || body.action === "invite_staff") {
      // PRD 13.2: rate-limit invitations (20 per inviter per hour)
      const { data: ok } = await db.rpc("security_take_rate", {
        p_bucket: `invite:${u.user.id}`,
        p_limit: 20,
        p_window: 3600,
      });
      if (ok !== true) return json({ error: "Too many invitations. Please try again later." }, 429);
    }
    if (body.action === "invite_member") {
      const { data: orgId } = await userDb.rpc("my_org_id");
      const { data: owner } = await userDb.rpc("is_org_owner", { target_org: orgId });
      if (!owner) return json({ error: "Only the practice owner can invite teammates" }, 403);
      if (!validEmail(body.email)) return json({ error: "Enter a valid email" }, 400);
      // Plan user limit: active users plus open invitations (test/internal practices exempt).
      const { data: seats } = await db.rpc("org_seat_status", { p_org: orgId });
      const s = seats as {
        plan: string;
        limit: number | null;
        active: number;
        pending: number;
        exempt: boolean;
      } | null;
      if (s && !s.exempt && s.limit !== null && s.active + s.pending >= s.limit)
        return json(
          {
            error: `Your plan includes ${s.limit} user${s.limit === 1 ? "" : "s"}. Make a user inactive, cancel an invitation, or talk to us to add more.`,
          },
          409,
        );
      const inviteEmail = body.email.trim().toLowerCase();
      // Per practice: 10 invites a day; per address: first send plus 3 re-sends a day. Refusals are logged too.
      const { data: orgOk } = await db.rpc("security_take_rate", {
        p_bucket: `invite_org:${orgId}`,
        p_limit: 10,
        p_window: 86400,
      });
      const { data: addrOk } =
        orgOk === true
          ? await db.rpc("security_take_rate", {
              p_bucket: `invite_addr:${orgId}:${await sha256(inviteEmail)}`,
              p_limit: 4,
              p_window: 86400,
            })
          : { data: false };
      if (orgOk !== true || addrOk !== true) {
        await db.from("audit_log").insert({
          actor_id: u.user.id,
          org_id: orgId,
          action:
            orgOk !== true
              ? "invite_refused:practice_daily_limit"
              : "invite_refused:address_resend_limit",
          entity: "invitations",
        });
        return json(
          {
            error:
              orgOk !== true
                ? "Your practice has sent 10 invitations today. Please try again tomorrow."
                : "This address has already been invited 3 extra times today. Please try again tomorrow.",
          },
          429,
        );
      }
      const role = body.role === "practice_owner" ? "practice_owner" : "practice_member";
      const raw = toHex(crypto.getRandomValues(new Uint8Array(32)));
      const expiresAt = new Date(Date.now() + 7 * 864e5).toISOString();
      const ins = await db
        .from("invitations")
        .insert({
          org_id: orgId,
          email: body.email.trim().toLowerCase(),
          role,
          invited_by: u.user.id,
          token_hash: await sha256(raw),
          expires_at: expiresAt,
        })
        .select("id")
        .single();
      if (ins.error) throw new Error(ins.error.message);
      const path = `/accept-invite?token=${raw}`;
      const [inviter, practice] = await Promise.all([
        userDb.from("profiles").select("full_name").eq("id", u.user.id).maybeSingle(),
        userDb.from("organizations").select("name").eq("id", orgId).maybeSingle(),
      ]);
      await db.rpc("queue_email", {
        p_org: orgId,
        p_template: "invite",
        p_data: { path, role, expires_at: expiresAt, inviter: inviter.data?.full_name ?? "A colleague", practice: practice.data?.name ?? "your practice" },
        p_dedupe: `invite:${ins.data.id}`,
        p_to: body.email.trim().toLowerCase(),
      });
      await db.from("audit_log").insert({
        actor_id: u.user.id,
        org_id: orgId,
        action: "invite_member",
        entity: "invitations",
        entity_id: ins.data.id,
      });
      fetch(`${url}/functions/v1/send-email`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      }).catch(() => null);
      return json({ invitation_id: ins.data.id, link: `${base}${path}` });
    }

    const { data: isAdmin } = await userDb.rpc("is_admin");
    if (!isAdmin) return json({ error: "Admins only (sign in with MFA)" }, 403);

    if (body.action === "invite_staff") {
      if (!validEmail(body.email)) return json({ error: "Enter a valid email" }, 400);
      if (!["coder", "sales", "admin"].includes(body.role))
        return json({ error: "Role must be coder, sales or admin" }, 400);
      const email = body.email.trim().toLowerCase();
      let userId: string | null = null,
        link: string | null = null;
      const inv = await db.auth.admin.inviteUserByEmail(email, {
        data: { full_name: body.full_name ?? null },
        redirectTo: `${base}/reset-password`,
      });
      if (inv.data?.user) userId = inv.data.user.id;
      else {
        // email sending not configured: create the user and hand the admin a one-time set-password link
        const created = await db.auth.admin.createUser({
          email,
          email_confirm: true,
          user_metadata: { full_name: body.full_name ?? null },
        });
        if (created.error) throw new Error(created.error.message);
        userId = created.data.user.id;
        const gl = await db.auth.admin.generateLink({
          type: "recovery",
          email,
          options: { redirectTo: `${base}/reset-password` },
        });
        link = gl.data?.properties?.action_link ?? null;
      }
      const prof = await db
        .from("profiles")
        .upsert(
          { id: userId, org_id: INTERNAL_ORG, full_name: body.full_name ?? email, role: body.role },
          { onConflict: "id" },
        );
      if (prof.error) throw new Error(prof.error.message);
      await db.from("audit_log").insert({
        actor_id: u.user.id,
        action: `invite_staff:${body.role}`,
        entity: "profiles",
        entity_id: userId,
      });
      return json({ user_id: userId, invited_by_email: !link, link });
    }

    if (body.action === "set_member_active") {
      // Owner (own practice) or admin chooses who stays active within the plan's user limit. Nobody is deleted.
      if (typeof body.user_id !== "string" || typeof body.active !== "boolean")
        return json({ error: "Invalid request" }, 400);
      if (body.user_id === u.user.id)
        return json({ error: "You can't make yourself inactive" }, 400);
      const { data: me } = await db
        .from("profiles")
        .select("org_id, role")
        .eq("id", u.user.id)
        .single();
      const { data: t } = await db
        .from("profiles")
        .select("org_id, role, deactivated_at")
        .eq("id", body.user_id)
        .single();
      if (!t || !["practice_owner", "practice_member"].includes(t.role))
        return json({ error: "User not found" }, 404);
      if (!(me?.role === "admin" || (me?.role === "practice_owner" && me.org_id === t.org_id)))
        return json({ error: "Only the practice owner can change this" }, 403);
      if (body.active && t.deactivated_at) {
        const { data: seats } = await db.rpc("org_seat_status", { p_org: t.org_id });
        const s = seats as { limit: number | null; active: number; exempt: boolean } | null;
        if (s && !s.exempt && s.limit !== null && s.active >= s.limit)
          return json(
            {
              error: `Your plan includes ${s.limit} active user${s.limit === 1 ? "" : "s"}. Make someone else inactive first.`,
            },
            409,
          );
      }
      const r = await db.auth.admin.updateUserById(body.user_id, {
        ban_duration: body.active ? "none" : "876000h",
      });
      if (r.error) return json({ error: "Could not change this user. Please try again." }, 503);
      const upd = await db
        .from("profiles")
        .update({ deactivated_at: body.active ? null : new Date().toISOString() })
        .eq("id", body.user_id);
      if (upd.error) {
        await db.auth.admin.updateUserById(body.user_id, {
          ban_duration: body.active ? "876000h" : "none",
        });
        return json(
          {
            error: /PLAN_LIMIT/.test(upd.error.message)
              ? upd.error.message.replace(/^.*?PLAN_LIMIT:\s*/s, "")
              : "Could not change this user. Please try again.",
          },
          409,
        );
      }
      // inactive = signed out everywhere now (same as Reset two-step), not when the token expires
      if (!body.active) {
        const { error: endError } = await db.rpc(
          "mfa_end_all_sessions" as never,
          { p_user: body.user_id } as never,
        );
        if (endError)
          return json(
            { error: "User is inactive but could not be signed out. Please try again." },
            503,
          );
      }
      await db.from("audit_log").insert({
        actor_id: u.user.id,
        org_id: t.org_id,
        action: body.active ? "member_reactivated" : "member_deactivated",
        entity: "profiles",
        entity_id: body.user_id,
      });
      return json({ ok: true });
    }

    if (body.action === "disable_staff") {
      if (body.user_id === u.user.id) return json({ error: "You cannot disable yourself" }, 400);
      const { data: p } = await db
        .from("profiles")
        .select("org_id")
        .eq("id", body.user_id)
        .single();
      if (p?.org_id !== INTERNAL_ORG) return json({ error: "Internal user not found" }, 404);
      const r = await db.auth.admin.updateUserById(body.user_id, { ban_duration: "876000h" });
      if (r.error) throw new Error(r.error.message);
      await db.from("org_assignments").delete().eq("user_id", body.user_id);
      await db.from("audit_log").insert({
        actor_id: u.user.id,
        action: "disable_staff",
        entity: "profiles",
        entity_id: body.user_id,
      });
      return json({ ok: true });
    }
    if (body.action === "unlock_account") {
      // Clears a sign-in wait or the 10-failures-in-24-hours lock. Admin only, audit-logged.
      let email: string | null = null,
        target: string | null = null;
      if (typeof body.user_id === "string") {
        const r = await db.auth.admin.getUserById(body.user_id);
        email = r.data?.user?.email ?? null;
        target = r.data?.user?.id ?? null;
      } else if (validEmail(body.email)) email = body.email.trim().toLowerCase();
      if (!email) return json({ error: "User not found" }, 404);
      const { securityHash } = await import("./_shared/security.server");
      const hash = await securityHash(`email:${email.toLowerCase()}`);
      const { data: before, error: readErr } = await db
        .from("security_login_state")
        .select("locked_until, next_allowed")
        .eq("email_hash", hash)
        .maybeSingle();
      if (readErr) return json({ error: "Could not unlock this account. Please try again." }, 503);
      // Locked = permanent lock or a wait still running; old counters alone are not a lock.
      const wasLocked =
        !!before &&
        (!!before.locked_until ||
          (!!before.next_allowed && new Date(before.next_allowed) > new Date()));
      const { error } = await db
        .from("security_login_state")
        .update({ failures: 0, locked_until: null, next_allowed: null, pending_until: null })
        .eq("email_hash", hash);
      if (error) return json({ error: "Could not unlock this account. Please try again." }, 503);
      await db.from("audit_log").insert({
        actor_id: u.user.id,
        action: wasLocked ? "unlock_account" : "unlock_account:not_locked",
        entity: "security_login_state",
        entity_id: target,
      });
      return json({ ok: true, was_locked: wasLocked });
    }
    if (body.action === "reset_mfa") {
      if (typeof body.user_id !== "string") return json({ error: "User not found" }, 400);
      if (body.user_id === u.user.id)
        return json({ error: "You can't reset your own two-step sign-in" }, 400);
      const { handleMfa } = await import("./mfa.server");
      return handleMfa(
        new Request(req.url, {
          method: "POST",
          headers: req.headers,
          body: JSON.stringify({ action: "admin_reset", user_id: body.user_id }),
        }),
      );
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 400);
  }
}

if (!Deno.env.get("MANAGE_USERS_TEST")) Deno.serve(handler);
