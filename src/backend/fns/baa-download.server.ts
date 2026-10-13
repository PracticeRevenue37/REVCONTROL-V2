import { authenticatedSecurity } from './_shared/security.server';
import { baaPdf } from './email-delivery.server';
import { PHI_URL_SECONDS } from '@/lib/file-security';

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Authorize the practice and log access before returning a short-lived private link. */
export async function handleBaaDownload(request: Request): Promise<Response> {
  if (request.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: 'Please sign in again.' }, 401);
  if (!auth.ctx.org_id || !['practice_owner', 'practice_member'].includes(auth.ctx.role ?? '')) return reply({ error: 'Not allowed.' }, 403);
  const stepUp = await auth.db.rpc('security_require_step_up');
  if (stepUp.error) return reply({ error: 'Please verify your identity again.' }, 403);
  const body = await request.json().catch(() => null);
  if (typeof body?.agreement_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.agreement_id)) return reply({ error: 'Invalid request.' }, 400);
  const { data: agreement, error } = await auth.db.from('baa_agreements')
    .select('id,org_id,signer_name,signer_title,baa_version,signed_at,signed_ip')
    .eq('id', body.agreement_id).eq('org_id', auth.ctx.org_id).maybeSingle();
  if (error || !agreement) return reply({ error: 'Agreement not found.' }, 404);
  const { data: org, error: orgError } = await auth.db.from('organizations').select('name').eq('id', auth.ctx.org_id).maybeSingle();
  if (orgError || !org) return reply({ error: 'Download unavailable.' }, 503);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const bucket = await supabaseAdmin.storage.getBucket('uploads');
  if (bucket.error || !bucket.data || bucket.data.public !== false) return reply({ error: 'Download unavailable.' }, 503);
  const base64 = await baaPdf({ practice: org.name, signer: agreement.signer_name, title: agreement.signer_title,
    version: agreement.baa_version, signedAt: agreement.signed_at, ip: agreement.signed_ip });
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  const path = `${auth.ctx.org_id}/baa/${agreement.id}.pdf`;
  const storage = supabaseAdmin.storage.from('uploads');
  const uploaded = await storage.upload(path, bytes, { contentType: 'application/pdf', upsert: true });
  if (uploaded.error) return reply({ error: 'Download unavailable.' }, 503);
  const logged = await supabaseAdmin.from('audit_log').insert({ actor_id: auth.user.id, org_id: auth.ctx.org_id,
    action: 'download_baa', entity: 'baa_agreements', entity_id: agreement.id });
  if (logged.error) return reply({ error: 'Download unavailable.' }, 503);
  const signed = await storage.createSignedUrl(path, PHI_URL_SECONDS, { download: 'Signed-BAA.pdf' });
  if (signed.error || !signed.data?.signedUrl) return reply({ error: 'Download unavailable.' }, 503);
  return reply({ url: signed.data.signedUrl, expires_in: PHI_URL_SECONDS });
}

export const getHandler = () => handleBaaDownload;