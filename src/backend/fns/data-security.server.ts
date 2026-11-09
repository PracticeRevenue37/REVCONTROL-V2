import { authenticatedSecurity, safeSecurityError } from "./_shared/security.server";
export async function handleDataSecurity(request: Request) {
  const auth = await authenticatedSecurity(request);
  if (!auth) return safeSecurityError(401);
  const { data: admin } = await auth.db.rpc("is_admin");
  if (!admin) return safeSecurityError();
  const { error } = await auth.db.rpc("security_require_step_up");
  if (error) return safeSecurityError();
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    days?: number;
  } | null;
  if (!body) return safeSecurityError(400);
  if (body.action === "integrity") {
    const checked = await auth.db.rpc("verify_audit_integrity");
    if (checked.error) return safeSecurityError(503);
    const valid = (checked.data as { valid?: boolean } | null)?.valid === true;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const written = await supabaseAdmin
      .from("audit_log")
      .insert({
        actor_id: auth.user.id,
        action: valid ? "audit_integrity_passed" : "audit_integrity_failed",
        entity: "audit_log",
      });
    if (written.error) return safeSecurityError(503);
    return Response.json(
      {
        ok: valid,
        message: valid ? "Audit log integrity verified." : "Audit log integrity check failed.",
      },
      { status: valid ? 200 : 409, headers: { "Cache-Control": "no-store" } },
    );
  }
  return safeSecurityError(400);
}
