-- UNAPPLIED. Captured ACL retained. No setting value is written by this proposal.
CREATE OR REPLACE FUNCTION public.admin_set_setting(p_key text, p_value jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM public.security_require_step_up();
  PERFORM public.require_admin();
  IF p_key='retention.days_after_release' THEN
    IF jsonb_typeof(p_value) IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'RETENTION_DAYS_INVALID';
    END IF;
    IF (p_value::text)::numeric <> trunc((p_value::text)::numeric)
      OR (p_value::text)::numeric NOT BETWEEN 1 AND 3650 THEN
      RAISE EXCEPTION 'RETENTION_DAYS_INVALID';
    END IF;
    INSERT INTO public.engine_settings(key,value,updated_by,updated_at)
      VALUES(p_key,p_value,auth.uid(),now())
      ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,
        updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at;
  ELSE
    UPDATE public.engine_settings SET value=p_value,updated_by=auth.uid(),updated_at=now()
      WHERE key=p_key;
    IF NOT FOUND THEN RAISE EXCEPTION 'Unknown setting %',p_key; END IF;
  END IF;
  INSERT INTO public.audit_log(actor_id,action,entity)
    VALUES(auth.uid(),'update_setting:'||p_key,'engine_settings');
END $$;
-- CREATE OR REPLACE preserves existing authenticated/service_role EXECUTE permissions.
