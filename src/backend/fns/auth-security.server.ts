import { authenticatedSecurity, requestIp, safeSecurityError, securityClient, securityHash, takeRate } from './_shared/security.server';

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export async function handleAuthSecurity(request: Request) {
  try {
    const b = await request.json().catch(() => null) as { action?: string; email?: string; password?: string; code?: string; token?: string } | null;
    if (!b || !['login','reset','magic','step-up','upload'].includes(b.action ?? '')) return safeSecurityError(400);
    const ipHash = await securityHash(`ip:${requestIp(request)}`);
    if (b.action === 'step-up' || b.action === 'upload') {
      const auth = await authenticatedSecurity(request);
      if (!auth) return safeSecurityError(401);
      if (!await takeRate(`${b.action}:${auth.user.id}`, b.action === 'upload' ? 30 : 10, b.action === 'upload' ? 3600 : 900)) return safeSecurityError(429);
      if (b.action === 'upload') return json({ ok: true });
      let verified = false;
      if (b.code && /^\d{6}$/.test(b.code)) {
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const { data } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId: auth.user.id });
        const factor = data?.factors.find(f => f.status === 'verified' && f.factor_type === 'totp');
        if (factor) {
          const base = process.env['SUPABASE_URL'];
          const headers = { apikey: process.env['SUPABASE_PUBLISHABLE_KEY'] ?? '', Authorization: `Bearer ${auth.token}`, 'Content-Type': 'application/json' };
          const response = await fetch(`${base}/auth/v1/factors/${factor.id}/challenge`, { method: 'POST', headers, body: '{}' });
          const challenge = await response.json() as { id?: string };
          if (response.ok && challenge.id) {
            const result = await fetch(`${base}/auth/v1/factors/${factor.id}/verify`, { method: 'POST', headers, body: JSON.stringify({ challenge_id: challenge.id, code: b.code }) });
            verified = result.ok;
          }
        }
      } else if (b.password && b.password.length <= 128 && auth.user.email) {
        const check = await stepUpClient();
        const result = await check.auth.signInWithPassword({ email: auth.user.email, password: b.password });
        verified = !result.error && result.data.user?.id === auth.user.id;
        if (result.data.session) await check.auth.signOut({ scope: 'local' });
      }
      if (!verified) return safeSecurityError();
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const { error } = await supabaseAdmin.from('security_session_proofs').upsert({ session_id: auth.sessionId, user_id: auth.user.id, verified_at: new Date().toISOString(), verification_method: b.code ? 'mfa' : 'password' });
      if (error) return safeSecurityError(503);
      const logged = await supabaseAdmin.from('audit_log').insert({ actor_id: auth.user.id, action: 'security_step_up', entity: 'security_sessions' });
      if (logged.error) { await supabaseAdmin.from('security_session_proofs').delete().eq('session_id', auth.sessionId); return safeSecurityError(503); }
      return json({ ok: true });
    }
    const email = b.email?.trim().toLowerCase();
    if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return safeSecurityError(400);
    const emailHash = await securityHash(`email:${email}`);
    const action = b.action ?? 'login';
    const ipAllowed = await takeRate(`${action}:ip:${ipHash}`, action === 'login' ? 60 : 10, 900);
    const emailAllowed = await takeRate(`${action}:email:${emailHash}`, action === 'login' ? 40 : 3, 900);
    if (!ipAllowed || !emailAllowed) return safeSecurityError(429);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: state, error: stateError } = await supabaseAdmin.rpc('security_login_begin', { p_email_hash: emailHash });
    const s = state as { allowed?: boolean; captcha?: boolean; retry_after?: number } | null;
    if (stateError || !s) return safeSecurityError(503);
    const turnstile = await import('@/lib/turnstile.server');
    const captchaEnabled = turnstile.turnstileEnabled();
    if (!s.allowed) return json({ error: (s.retry_after ?? 0) > 60 ? `Too many unsuccessful attempts. Sign-in is paused — try again in about ${Math.ceil((s.retry_after ?? 0) / 60)} minutes.` : 'Please try again later.', captcha: captchaEnabled, retry_after: s.retry_after }, 429);
    const finish = (failed: boolean) => supabaseAdmin.rpc('security_login_finish', { p_email_hash: emailHash, p_ip_hash: ipHash, p_failed: failed, p_email: email });
    // Turnstile is required on every sign-in, sign-in link and password reset request once keys are set;
    // the token is also forwarded so the sign-in service can enforce CAPTCHA itself once it is switched on.
    const captchaToken = b.token && b.token.length <= 4096 ? b.token : undefined;
    if (!(await turnstile.authTurnstileOk(b.token))) {
      await finish(false); return json({ error: 'Please complete the security check.', captcha: true }, 400);
    }
    const client = securityClient();
    if (action === 'login') {
      if (!b.password || b.password.length > 128) { await finish(true); return json({ error: 'Sign-in unsuccessful. Check your details and try again.' }, 401); }
      const result = await client.auth.signInWithPassword({ email, password: b.password, options: { captchaToken } });
      const failed = !!result.error || !result.data.session;
      const final = await finish(failed);
      if (final.error) return safeSecurityError(503);
      const flags = final.data as { captcha?: boolean; locked?: boolean } | null;
      const obs = await import('./_shared/observability.server');
      // account_locked is recorded (and the user emailed) by security_login_finish itself
      if (failed && flags?.locked) return json({ error: 'Too many unsuccessful attempts. For your security, sign-in is paused for 15 minutes.', locked: true, retry_after: 900 }, 429);
      if (!failed) await obs.recordSecurityEvent('login_success', { userId: result.data.user?.id, emailHash, ipHash });
      if (failed) return json({ error: 'Sign-in unsuccessful. Check your details and try again.', captcha: captchaEnabled }, 401);
      return json({ session: result.data.session });
    }
    const base = process.env['APP_BASE_URL'];
    if (!base || !/^https:\/\//.test(base)) { await finish(false); return safeSecurityError(503); }
    if (action === 'reset') {
      await client.auth.resetPasswordForEmail(email, { captchaToken, redirectTo: `${base.replace(/\/$/, '')}/reset-password` });
      await (await import('./_shared/observability.server')).recordSecurityEvent('password_reset_requested', { emailHash, ipHash });
    }
    else await client.auth.signInWithOtp({ email, options: { captchaToken, shouldCreateUser: false, emailRedirectTo: `${base.replace(/\/$/, '')}/login` } });
    await finish(false);
    return json({ ok: true });
  } catch { return safeSecurityError(503); }
}

/** Password re-check for step-up has no widget; requests made with the server key skip the sign-in service's CAPTCHA. */
async function stepUpClient() {
  const { createClient } = await import('@supabase/supabase-js');
  const url = process.env['SUPABASE_URL']; const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) return securityClient();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: {
    fetch: (input, init) => { const h = new Headers(init?.headers); if (key.startsWith('sb_') && h.get('Authorization') === `Bearer ${key}`) h.delete('Authorization'); h.set('apikey', key); return fetch(input, { ...init, headers: h }); },
  } });
}
