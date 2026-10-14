import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { STAFF_MFA_REQUIRED, percentage, type ControlData, type EventRow } from '@/lib/admin/control-center';

function response(body: unknown, status = 200) { return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } }); }
async function rows(db: SupabaseClient, table: string, columns: string, sinceColumn?: string, since?: string) {
  const result: Record<string, any>[] = [];
  for (let offset = 0; ; offset += 1000) {
    let q = db.from(table).select(columns).order('id').range(offset, offset + 999);
    if (sinceColumn && since) q = q.gte(sinceColumn, since);
    const { data, error } = await q;
    if (error) throw new Error('DATA_UNAVAILABLE');
    const page = data as unknown as Record<string, any>[];
    result.push(...page); if (page.length < 1000) return result;
  }
}
export async function handleAdminControl(req: Request) {
  if (req.method !== 'POST') return response({ error: 'POST required' }, 405);
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response({ error: 'Admin monitoring unavailable' }, 503);
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || token === key) return response({ error: 'Sign in required' }, 401);
  const db = createClient(url, key, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: user, error: userError } = await db.auth.getUser(token);
  if (userError || !user.user) return response({ error: 'Sign in required' }, 401);
    const { data: claims, error: claimsError } = await db.auth.getClaims(token);
  const { data: admin, error: roleError } = await db.rpc('is_admin');
  if (roleError || !admin) return response({ error: 'Admin only' }, 403);
  if (STAFF_MFA_REQUIRED && (claimsError || claims?.claims.aal !== 'aal2')) return response({ error: 'Authenticator verification required', code: 'MFA_REQUIRED' }, 403);
  let body: { action?: string; code?: string };
  try { body = await req.json(); } catch { return response({ error: 'Invalid request' }, 400); }
  if (body.action && body.action !== 'metrics') {
    if (!['hourly', 'emails', 'integrity'].includes(body.action)) return response({ error: 'Action not connected' }, 400);
    if (!/^\d{6}$/.test(body.code ?? '')) return response({ error: 'Enter your current authenticator code' }, 400);
    // Fresh step-up is verified by Auth on the server for every action. No client proof is trusted.
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) return response({ error: 'Action service unavailable' }, 503);
    const privileged = createClient(url, serviceKey, { auth: { persistSession: false } });
    const factors = await privileged.auth.admin.mfa.listFactors({ userId: user.user.id });
    if (factors.error) return response({ error: 'Authenticator service unavailable' }, 503);
    const factor = factors.data.factors.find(f => f.status === 'verified' && f.factor_type === 'totp');
    if (!factor) return response({ error: 'Verified authenticator required' }, 403);
    const authHeaders = { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const ch = await fetch(`${url}/auth/v1/factors/${factor.id}/challenge`, { method: 'POST', headers: authHeaders, body: '{}' });
    const challenge = await ch.json() as { id?: string };
    if (!ch.ok || !challenge.id) return response({ error: 'Reauthentication failed' }, 403);
    const verified = await fetch(`${url}/auth/v1/factors/${factor.id}/verify`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ challenge_id: challenge.id, code: body.code }) });
    if (!verified.ok) return response({ error: 'Authenticator code was not accepted' }, 403);
    const logged = await privileged.from('audit_log').insert({ actor_id: user.user.id, action: `admin_control_requested:${body.action}`, entity: 'admin_control' });
    if (logged.error) return response({ error: 'Audit log unavailable; action cancelled' }, 503);
    try {
      if (body.action === 'integrity') {
        const checked = await privileged.rpc('verify_audit_integrity');
        if (checked.error) return response({ error: 'Integrity verification unavailable.' }, 503);
        const valid = (checked.data as { valid?: boolean } | null)?.valid === true;
        await privileged.from('audit_log').insert({ actor_id: user.user.id, action: valid ? 'audit_integrity_passed' : 'audit_integrity_failed', entity: 'audit_log' });
        return response({ ok: valid, message: valid ? 'Audit log integrity verified.' : 'Audit log integrity check failed.' }, valid ? 200 : 409);
      }
      const { runFunction } = await import('./registry.server');
      const name = body.action === 'emails' ? 'send-email' : 'daily-jobs';
      const action = 'hourly';
      const result = await runFunction(name, new Request('http://internal/admin-action', { method: 'POST', headers: { Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body.action === 'emails' ? {} : { action }) }));
      const outcome = result.ok ? 'completed' : 'failed';
      const written = await privileged.from('audit_log').insert({ actor_id: user.user.id, action: `admin_control_${outcome}:${body.action}`, entity: 'admin_control' });
      if (written.error) return response({ error: 'Action finished but result logging failed' }, 503);
      return response({ ok: result.ok, message: result.ok ? 'Action completed. Audit log updated.' : 'Action failed. Audit log updated.' }, result.ok ? 200 : 503);
    } catch {
      await privileged.from('audit_log').insert({ actor_id: user.user.id, action: `admin_control_failed:${body.action}`, entity: 'admin_control' });
      return response({ error: 'Action failed. Check the audit log.' }, 503);
    }
  }
  const now = new Date(), since = new Date(now.getTime() - 30 * 864e5).toISOString(), day = new Date(now.getTime() - 864e5).toISOString();
  const unavailable: string[] = [];
  async function safe<T>(name: string, fn: () => Promise<T>): Promise<T | null> { try { return await fn(); } catch { unavailable.push(name); return null; } }
  const [runs, files, reviews, emails, tickets, users, refs, engine] = await Promise.all([
    safe('Audit runs', () => rows(db, 'audit_runs', 'id,status,created_at,finished_at', 'created_at', since)),
    safe('Uploads', () => rows(db, 'files', 'id,status,detected_type,created_at', 'created_at', since)),
    safe('Chart review', () => rows(db, 'ai_reviews', 'id,valid,created_at', 'created_at', since)),
    safe('Email delivery', () => rows(db, 'email_outbox', 'id,status,error,created_at,sent_at', 'created_at', since)),
    safe('Support', () => rows(db, 'support_tickets', 'id,status')),
    safe('Users and MFA', async () => {
      const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!service) throw new Error('DATA_UNAVAILABLE');
      // is_admin and signed AAL2 claims have already been verified above.
      // Auth data stays on the server; only role/MFA counts leave this handler.
      const access = createClient(url, service, { auth: { persistSession: false } });
      const profiles = await rows(access, 'profiles', 'id,role');
      const users: { role: string; mfa_enrolled: boolean; last_sign_in_at: string | null }[] = [];
      for (let page = 1; ; page++) {
        const result = await access.auth.admin.listUsers({ page, perPage: 1000 });
        if (result.error) throw result.error;
        for (const u of result.data.users) {
          const profile = profiles.find(p => p.id === u.id);
          if (profile) users.push({ role: profile.role, mfa_enrolled: (u.factors ?? []).some(f => f.status === 'verified'), last_sign_in_at: u.last_sign_in_at ?? null });
        }
        if (result.data.users.length < 1000) return users;
      }
    }),
    safe('Reference reload', async () => { const { data, error } = await db.from('ref_datasets').select('dataset,status,loaded_at'); if (error) throw error; return data ?? []; }),
    safe('Engine jobs', () => rows(db, 'engine_jobs', 'id,status,started_at,finished_at,error_code', 'started_at', since)),
  ]);
  const fixedCodes = new Set(['EMAIL_NOT_CONFIGURED','EMAIL_REJECTED','EMAIL_PROVIDER_UNAVAILABLE','EMAIL_FAILED','DEPENDENCY_UNAVAILABLE','INTERNAL','OPERATION_FAILED']);
  const events = (data: Record<string, any>[] | null, ok: (r: any) => boolean): EventRow[] | null => data?.map(r => ({ at: r.created_at ?? r.finished_at ?? r.started_at, ok: ok(r), code: fixedCodes.has(r.error_code ?? r.error) ? r.error_code ?? r.error : 'OPERATION_FAILED' })) ?? null;
  const terminalRuns = runs?.filter(r => ['complete', 'failed'].includes(r.status)) ?? null;
  const audits = events(terminalRuns, r => r.status === 'complete');
  const reviewEvents = events(reviews?.filter(r => typeof r.valid === 'boolean') ?? null, r => r.valid);
  const parseEvents = events(files?.filter(r => ['parsed','ready','failed','error'].includes(r.status)) ?? null, r => ['parsed','ready'].includes(r.status));
  const emailEvents = events(emails?.filter(r => ['sent','failed'].includes(r.status)) ?? null, r => r.status === 'sent');
  const rate = (e: EventRow[] | null) => e ? percentage(e.filter(r => r.ok).length, e.length) : null;
  const data: ControlData = {
    generatedAt: now.toISOString(), auditRate: rate(audits), aiRate: null,
    support: tickets ? { open: tickets.filter(r => r.status !== 'resolved').length, waiting: tickets.filter(r => r.status === 'open').length } : null,
    users: users ? { total: users.length, enabled: users.filter(u => u.mfa_enrolled).length, active: users.filter(u => u.last_sign_in_at && u.last_sign_in_at >= day).length,
      roles: ['practice_owner','practice_member','coder','sales','admin'].map(role => ({ role, count: users.filter(u => u.role === role).length, withoutMfa: users.filter(u => u.role === role && !u.mfa_enrolled).length })) } : null,
    uploads: files?.map(r => ({ at: r.created_at, type: r.detected_type ?? 'unknown' })) ?? null, audits,
    services: [{ label: 'Parser', rate: rate(parseEvents), events: parseEvents }, { label: 'Audit engine', rate: rate(events(engine?.filter(r => ['done','failed'].includes(r.status)) ?? null, r => r.status === 'done')), events: audits }, { label: 'AI summary', rate: null, events: null }, { label: 'Email delivery', rate: rate(emailEvents), events: emailEvents }, { label: 'OIG reload', rate: null, events: null }, { label: 'Tier 2 review', rate: rate(reviewEvents), events: reviewEvents }],
    reference: refs?.map(r => ({ dataset: r.dataset, status: r.status, loadedAt: r.loaded_at })) ?? null,
    unavailable: [...unavailable, 'AI summary attempt telemetry', 'Background job execution history', 'Login event history and failed logins', 'Suspicious alerts and locked accounts', 'Storage error history', 'Reference reload attempt history'],
  };
  return response(data);
}
