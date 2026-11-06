-- Stale failed emails (all 3 attempts used, created before Gmail switch) are kept for history but marked expired so they never send.
ALTER TABLE public.email_outbox DROP CONSTRAINT email_outbox_status_check;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_status_check CHECK (status = ANY (ARRAY['pending','sent','skipped','failed','expired']));
WITH x AS (
  UPDATE public.email_outbox SET status = 'expired'
  WHERE status = 'failed' AND attempts >= 3 AND created_at < '2026-11-06 13:17:00+00'
  RETURNING id
)
INSERT INTO public.audit_log (actor_id, org_id, action, entity)
SELECT NULL, NULL, 'email_outbox_expired_' || count(*), 'email_outbox' FROM x;