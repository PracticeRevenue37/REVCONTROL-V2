-- UNAPPLIED. Existing RLS and hash-only identity storage are unchanged.
CREATE OR REPLACE FUNCTION public.admin_failed_signins()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE output jsonb;
BEGIN
  PERFORM public.require_admin();
  IF NOT public.security_session_valid() OR NOT public.internal_aal_ok()
    OR NOT public.feature_enabled('admin_failed_signins') THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'at', e.created_at, 'email', 'Unidentified · ' || left(coalesce(e.email_hash, 'unavailable'), 8),
    'ip', left(coalesce(e.ip_hash, 'unavailable'), 12), 'reason', 'Not recorded'
  ) ORDER BY e.created_at DESC), '[]'::jsonb) INTO output
  FROM (SELECT created_at,email_hash,ip_hash FROM public.security_events
    WHERE kind='login_failed' AND created_at>=now()-interval '24 hours'
    ORDER BY created_at DESC LIMIT 200) e;
  INSERT INTO public.audit_log(actor_id,action,entity)
    VALUES(auth.uid(),'view_failed_signins','security_events');
  RETURN output;
END $$;
REVOKE ALL ON FUNCTION public.admin_failed_signins() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_failed_signins() TO authenticated;
-- Missing feature row evaluates OFF. Register via existing Product switches only after approval.