import { beforeEach, describe, expect, it, vi } from 'vitest';
const { authenticatedSecurity, rpc } = vi.hoisted(() => ({ authenticatedSecurity: vi.fn(), rpc: vi.fn() }));
vi.mock('@/backend/fns/_shared/security.server', () => ({ authenticatedSecurity, safeSecurityError: (status: number) => Response.json({ error: 'Denied' }, { status }) }));
import { handleSummitDemo } from '@/backend/fns/summit-demo.server';
import { SUMMIT_DEMO_ORG } from '@/lib/summit-demo';
const request = (check_only = false) => new Request('http://localhost/api/public/fn/summit-demo', { method: 'POST', body: JSON.stringify({ org_id: SUMMIT_DEMO_ORG, check_only }) });
describe('Demo setup authorization and rollback dispatch', () => {
  beforeEach(() => vi.clearAllMocks());
  it('refuses signed-out callers without a database action', async () => {
    authenticatedSecurity.mockResolvedValue(null);
    expect((await handleSummitDemo(request())).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each(['practice_owner', 'practice_member', 'coder', 'sales'])('refuses %s without a database action', async role => {
    authenticatedSecurity.mockResolvedValue({ ctx: { role }, db: { rpc } });
    expect((await handleSummitDemo(request())).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('dispatches rehearsal with check_only true', async () => {
    authenticatedSecurity.mockResolvedValue({ ctx: { role: 'admin' }, db: { rpc } });
    rpc.mockResolvedValue({ data: { check_only: true }, error: null });
    expect((await handleSummitDemo(request(true))).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('admin_finish_summit_demo', { p_org: SUMMIT_DEMO_ORG, p_check_only: true });
  });
  it('does not claim success when the transaction refuses', async () => {
    authenticatedSecurity.mockResolvedValue({ ctx: { role: 'admin' }, db: { rpc } });
    rpc.mockResolvedValue({ data: null, error: { code: '42501' } });
    expect((await handleSummitDemo(request())).status).toBe(409);
  });
});