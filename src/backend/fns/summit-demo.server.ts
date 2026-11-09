import { authenticatedSecurity, safeSecurityError } from "./_shared/security.server";

export async function handleSummitDemo(request: Request) {
  const auth = await authenticatedSecurity(request);
  if (!auth) return safeSecurityError(401);
  if (auth.ctx.role !== "admin") return safeSecurityError(403);
  // Demo builder disabled 2 Nov 2026: engines read base tables, so demo rows would mix with audits.
  return Response.json(
    {
      error: "The demo builder is switched off. Build demos in a separate organization.",
      code: "DEMO_BUILDER_DISABLED",
    },
    { status: 410 },
  );
}
export const getHandler = () => handleSummitDemo;
