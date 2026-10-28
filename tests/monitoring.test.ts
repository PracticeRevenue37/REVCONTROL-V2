import { describe, expect, it } from 'vitest';
import { TARGETS, zohoTaskFor, type MonitoringAlert } from '@/lib/monitoring';

const alert = (o: Partial<MonitoringAlert>): MonitoringAlert => ({
  id: 'a', org_id: 'o', month: '2026-09-01', metric: 'denial_rate', payer_id: 'p', payer_name: 'SYNTH Spike Health',
  rule: 'target', severity: 'high', prev_value: 2.5, value: 17.5, baseline_mean: 2.5, baseline_sd: null, target: 5,
  drivers: [{ kind: 'CARC', code: '197', cnt: 5, prev_cnt: 0 }], suggested_action: 'Check prior auth.', status: 'open',
  zoho_status: null, created_at: '', ...o,
});

describe('monitoring targets', () => {
  it('uses the industry defaults the owner chose', () => {
    expect(TARGETS).toEqual({ denial_rate: 5, days_in_ar: 35, net_collection_rate: 96, practice_score: 80 });
  });
});

describe('Zoho task for a high alert', () => {
  it('names metric, change in points and the driver', () => {
    const t = zohoTaskFor(alert({}), { name: 'Test Practice', crm_lead_id: null }, 'https://x');
    expect(t.Description).toContain('2.5% → 17.5% (+15.0 points)');
    expect(t.Description).toContain('CARC 197 ×5');
    expect(t.Priority).toBe('High');
  });
  it('never includes dollar amounts, even for short-payment alerts', () => {
    const t = zohoTaskFor(alert({ metric: 'underpayment_usd', payer_name: null, prev_value: 1200, value: 9800, baseline_mean: 1000,
      drivers: [{ kind: 'CPT', code: '92557', cnt: 12 }] }), { name: 'Test Practice', crm_lead_id: '123' }, 'https://x');
    const text = JSON.stringify(t);
    expect(text).not.toMatch(/\$\d/);
    expect(text).not.toContain('9800');
    expect(text).not.toContain('9,800');
    expect(t['$se_module']).toBe('Leads');
  });
});
