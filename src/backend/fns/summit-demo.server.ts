import { authenticatedSecurity, safeSecurityError } from './_shared/security.server';

export async function handleSummitDemo(request: Request) {
  const auth = await authenticatedSecurity(request);
  if (!auth) return safeSecurityError(401);
  if (auth.ctx.role !== 'admin') return safeSecurityError(403);
  const body = await request.json().catch(() => null) as { org_id?: string; check_only?: boolean } | null;
  if (!body?.org_id) return safeSecurityError(400);
  const { data, error } = await auth.db.rpc('admin_finish_summit_demo', { p_org: body.org_id, p_check_only: body.check_only === true });
  if (error) return Response.json({ error: error.message === 'Active twelve-month demo required' ? 'The demo data was removed. Restore the twelve-month demo before finishing setup.' : 'Demo setup stopped safely. Verify your authenticator and check that all demo engines are complete.', code: error.code }, { status: 409 });
  return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
}
export const getHandler = () => handleSummitDemo;