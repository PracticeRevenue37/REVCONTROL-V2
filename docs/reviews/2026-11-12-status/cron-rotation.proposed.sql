-- REVIEW ONLY. No token read/return. Run only after supported conversion and publication.
-- One privileged transaction, operator attribution supplied by verified admin path.
DO $$
BEGIN
 UPDATE app_private.cron_config SET token=encode(gen_random_bytes(32),'hex') WHERE id=1;
 IF NOT FOUND THEN RAISE EXCEPTION 'CRON_CONFIG_MISSING'; END IF;
 INSERT INTO public.audit_log(actor_id,action,entity) VALUES(auth.uid(),'cron_token_rotated','cron_config');
END $$;
-- Desired replacement command (not a schedule definition): SELECT public.call_app_job('monitoring-monthly');
-- Undo is forward rotation only, never restoration of a retired token.
