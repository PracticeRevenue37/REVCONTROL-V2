// Service health (PRD 18.3) for /api/public/health and the admin dashboard. Aggregates only.
import { emailDeliveryRate, snapshot, type HealthSnapshot } from './alerts.server';

export type CheckStatus = 'ok' | 'degraded' | 'down' | 'not_configured';
export type Health = {
  status: 'ok' | 'degraded' | 'down';
  checkedAt: string;
  checks: { database: CheckStatus; storage: CheckStatus; ai: CheckStatus; email: CheckStatus; queue: CheckStatus; crm?: CheckStatus };
  queue: { waiting: number; running: number; waitingOver15m: number; oldestWaitingSeconds: number } | null;
  emailDelivery24h: number | null;
};

export function summarize(checks: Health['checks']): Health['status'] {
  const { crm: _crm, ...core } = checks; // Zoho is a sales add-on: never degrades platform health
  const v = Object.values(core);
  if (checks.database === 'down') return 'down';
  return v.some(c => c === 'down' || c === 'degraded') ? 'degraded' : 'ok';
}

export function healthFrom(s: HealthSnapshot | null, storageOk: boolean | null, aiConfigured: boolean, emailConfigured: boolean): Health {
  const rate = s ? emailDeliveryRate(s) : null;
  const checks: Health['checks'] = {
    database: s ? 'ok' : 'down',
    storage: storageOk === null ? 'down' : storageOk ? 'ok' : 'down',
    ai: !aiConfigured ? 'not_configured' : !s ? 'down' : s.ai_errors_1h > 0 ? 'degraded' : 'ok',
    email: !emailConfigured ? 'not_configured' : rate !== null && rate < 0.9 ? 'degraded' : 'ok',
    queue: !s ? 'down' : s.queue_stale > 0 ? 'degraded' : 'ok',
  };
  return {
    status: summarize(checks), checkedAt: new Date().toISOString(), checks,
    queue: s ? { waiting: s.queue_waiting, running: s.queue_running, waitingOver15m: s.queue_stale, oldestWaitingSeconds: s.oldest_waiting_seconds } : null,
    emailDelivery24h: rate === null ? null : Math.round(rate * 1000) / 10,
  };
}

export async function checkHealth(): Promise<Health> {
  let s: HealthSnapshot | null = null, storageOk: boolean | null = null;
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const [snap, buckets] = await Promise.all([snapshot(supabaseAdmin), supabaseAdmin.storage.listBuckets().catch(() => ({ error: true }))]);
    s = snap; storageOk = !(buckets as { error: unknown }).error;
  } catch { /* reported as down */ }
  const { providerConfigured } = await import('../email-delivery.server');
  const { zohoStatus } = await import('./zoho.server');
  const h = healthFrom(s, storageOk, !!(process.env['LOVABLE_API_KEY'] || process.env['ANTHROPIC_API_KEY']), providerConfigured());
  h.checks.crm = await zohoStatus();
  return h;
}
