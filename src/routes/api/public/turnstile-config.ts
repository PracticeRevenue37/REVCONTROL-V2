import { createFileRoute } from '@tanstack/react-router';
// Returns only the PUBLIC Turnstile site key (safe to expose; it is embedded in every page using the widget).
export const Route = createFileRoute('/api/public/turnstile-config')({ server: { handlers: { GET: async () => {
  const { turnstileEnabled } = await import('@/lib/turnstile.server');
  const { turnstileSiteKey } = await import('@/lib/turnstile-keys');
  const siteKey = turnstileEnabled() ? turnstileSiteKey() : '';
  return Response.json({ siteKey }, { headers: { 'Cache-Control': 'public, max-age=300' } });
},
  // Failure counter: stores only a short code (no email, no IP); rate-limited per hashed IP.
  POST: async ({ request }) => {
    const b = await request.json().catch(() => null) as { code?: unknown } | null;
    const code = typeof b?.code === 'string' && /^[0-9a-z]{1,12}$/.test(b.code) ? b.code : 'unknown';
    const sec = await import('@/backend/fns/_shared/security.server');
    const ipHash = await sec.securityHash(`ip:${sec.requestIp(request)}`);
    if (!await sec.takeRate(`turnstile_fail:${ipHash}`, 20, 3600)) return new Response(null, { status: 204 });
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    await supabaseAdmin.from('security_events').insert({ kind: `turnstile_failed:${code}` });
    return new Response(null, { status: 204 });
  },
} } });
