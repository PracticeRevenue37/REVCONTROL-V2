// "Talk to us" from the Unlock more card: one Zoho task for sales. Business contact/status only — no patient data, claims or dollar amounts.
import { isProductionEnv, serverAppEnv } from '@/lib/app-env';
import { authenticatedSecurity, takeRate } from './_shared/security.server';
import { ZOHO_GATEWAY, zohoConfigured, zohoHeaders } from './_shared/zoho.server';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export function getHandler() {
  return async (req: Request) => {
    const auth = await authenticatedSecurity(req);
    if (!auth?.ctx.org_id || !['practice_owner', 'practice_member'].includes(auth.ctx.role ?? '')) return json({ error: 'Not allowed' }, 403);
    const orgId = auth.ctx.org_id;
    if (!await takeRate(`plan-interest:${orgId}`, 3, 86400)) return json({ error: 'Please try again later.' }, 429);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: org } = await supabaseAdmin.from('organizations').select('name,plan,is_test,crm_lead_id').eq('id', orgId).single();
    if (!org) return json({ error: 'Not allowed' }, 403);
    let status: string;
    if (org.is_test) status = 'skipped_test';
    else if (!isProductionEnv(serverAppEnv())) status = 'skipped_nonproduction';
    else if (!zohoConfigured()) status = 'not_configured';
    else {
      const task: Record<string, unknown> = {
        Subject: `Monitoring upgrade interest — ${org.name}`.slice(0, 250),
        Due_Date: new Date(Date.now() + 86400000).toISOString().slice(0, 10), Priority: 'High', Status: 'Not Started',
        Description: [`Practice: ${org.name}`, `Current plan: ${org.plan}`, 'Asked to talk about the Monitoring plan from the Unlock more card.',
          `Open in REVLENS: ${process.env['APP_BASE_URL'] || ''}/admin/orgs/${orgId}`].join('\n'),
      };
      if (org.crm_lead_id) { task['What_Id'] = { id: org.crm_lead_id }; task['$se_module'] = 'Leads'; }
      const res = await fetch(`${ZOHO_GATEWAY}/Tasks`, { method: 'POST', headers: zohoHeaders(), body: JSON.stringify({ data: [task] }) }).catch(() => null);
      const body = res ? await res.json().catch(() => ({})) : {};
      status = res?.ok && (body as { data?: { status?: string }[] })?.data?.[0]?.status === 'success' ? 'sent' : 'failed';
      if (status === 'failed') console.error(JSON.stringify({ fn: 'plan-interest', code: res ? `ZOHO_${res.status}` : 'ZOHO_NETWORK' }));
    }
    await supabaseAdmin.from('audit_log').insert({ actor_id: auth.user.id, org_id: orgId, action: `plan_interest_${status}`, entity: 'organizations', entity_id: orgId });
    // The practice always gets a confirmation; sales follow-up failures are logged for staff.
    return json({ ok: true });
  };
}
