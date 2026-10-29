import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, checkHealth } = vi.hoisted(() => ({ rpc: vi.fn(), checkHealth: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc } }));
vi.mock('@/backend/fns/_shared/health.server', () => ({ checkHealth }));
import { Route } from '../src/routes/api/health';

const handler = (Route as unknown as { server: { handlers: { GET: () => Promise<Response> } } }).server.handlers.GET;
describe('disabled public status endpoint', () => {
  beforeEach(() => vi.clearAllMocks());
  it('returns 200 coming-soon without reading health or incidents when the flag is off', async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const response = await handler();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ comingSoon: true });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(rpc).toHaveBeenCalledWith('feature_enabled', { p_flag: 'status_page' });
    expect(checkHealth).not.toHaveBeenCalled();
  });
  it('preserves 503 for an actual flag lookup failure', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'UNAVAILABLE' } });
    const response = await handler();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'Status unavailable' });
    expect(checkHealth).not.toHaveBeenCalled();
  });
});