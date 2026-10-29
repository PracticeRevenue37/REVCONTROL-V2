import { createFileRoute } from '@tanstack/react-router';
// Returns only the PUBLIC Turnstile site key (safe to expose; it is embedded in every page using the widget).
export const Route = createFileRoute('/api/public/turnstile-config')({ server: { handlers: { GET: async () => {
  const { turnstileEnabled } = await import('@/lib/turnstile.server');
  const { turnstileSiteKey } = await import('@/lib/turnstile-keys');
  const siteKey = turnstileEnabled() ? turnstileSiteKey() : '';
  return Response.json({ siteKey }, { headers: { 'Cache-Control': 'public, max-age=300' } });
} } } });
