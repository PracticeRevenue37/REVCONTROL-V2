// Monthly monitoring job: SQL tick (runs, metrics, alerts, email) -> enqueue runs -> Zoho tasks for high alerts.
import type { SupabaseClient } from '@supabase/supabase-js';
import { isProductionEnv, serverAppEnv } from '@/lib/app-env';
import { zohoTaskFor, type MonitoringAlert } from '@/lib/monitoring';
import { ZOHO_GATEWAY, zohoConfigured, zohoHeaders } from './_shared/zoho.server';

type TaskResult = { alert_id: string; status: 'sent' | 'dry_run' | 'skipped_test' | 'skipped_nonproduction' | 'not_configured' | 'failed'; task?: Record<string, unknown>; code?: string };

/** Create Zoho tasks for high alerts. Test practices are never sent. dryRun returns the payload without calling Zoho. */
export async function zohoTasksForAlerts(db: SupabaseClient, alertIds: string[], opts: { dryRun?: boolean } = {}): Promise<TaskResult[]> {
  if (!alertIds.length) return [];
  const { data: alerts } = await db.from('monitoring_alerts').select('*').in('id', alertIds).eq('severity', 'high');
  const out: TaskResult[] = [];
  const baseUrl = process.env['APP_BASE_URL'] || '';
  for (const a of (alerts ?? []) as MonitoringAlert[]) {
    const { data: org } = await db.from('organizations').select('name,crm_lead_id,is_test').eq('id', a.org_id).single();
    if (!org) continue;
    const task = zohoTaskFor(a, org, baseUrl);
    let r: TaskResult;
    if (opts.dryRun) r = { alert_id: a.id, status: 'dry_run', task };
    else if (org.is_test) r = { alert_id: a.id, status: 'skipped_test' };
    else if (!isProductionEnv(serverAppEnv())) r = { alert_id: a.id, status: 'skipped_nonproduction' };
    else if (!zohoConfigured()) r = { alert_id: a.id, status: 'not_configured' };
    else {
      const res = await fetch(`${ZOHO_GATEWAY}/Tasks`, { method: 'POST', headers: zohoHeaders(), body: JSON.stringify({ data: [task] }) }).catch(() => null);
      const body = res ? await res.json().catch(() => ({})) : {};
      const ok = !!res?.ok && (body as { data?: { status?: string }[] })?.data?.[0]?.status === 'success';
      r = { alert_id: a.id, status: ok ? 'sent' : 'failed', code: res ? String(res.status) : 'network' };
    }
    if (!opts.dryRun) await db.from('monitoring_alerts').update({ zoho_status: r.status }).eq('id', a.id);
    out.push(r);
  }
  return out;
}

export async function runMonthlyMonitoring(db: SupabaseClient, today?: string) {
  const tick = await db.rpc('monitoring_monthly_tick', today ? { p_today: today } : {});
  if (tick.error) throw new Error('MONITORING_TICK_FAILED');
  const created = (tick.data ?? []) as { org_id: string; run_id: string; month: string; alerts: number }[];
  const { runAudit } = await import('./run-audit.server');
  for (const c of created) { try { await runAudit(db, c.run_id); } catch { console.error('MONITORING_ENQUEUE_FAILED'); } }
  const orgs = created.map((c) => c.org_id);
  let tasks: TaskResult[] = [];
  if (orgs.length) {
    const { data: high } = await db.from('monitoring_alerts').select('id').in('org_id', orgs).eq('severity', 'high').is('zoho_status', null)
      .in('month', [...new Set(created.map((c) => c.month))]);
    tasks = await zohoTasksForAlerts(db, (high ?? []).map((h) => h.id));
  }
  return { runs: created.length, alerts: created.reduce((n, c) => n + c.alerts, 0), zoho: tasks.map((t) => t.status) };
}
