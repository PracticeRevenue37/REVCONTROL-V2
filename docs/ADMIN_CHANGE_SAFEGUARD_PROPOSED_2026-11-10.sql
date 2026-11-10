-- UNAPPLIED. One migration transaction, only after reviewed SQL go.
-- Global engine_settings and feature_flags boundary. Does not alter engine math or audit hashes.
CREATE TABLE public.admin_upload_open_proofs (
  session_id uuid NOT NULL, verified_at timestamptz NOT NULL,
  consumed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(session_id,verified_at)
);
GRANT ALL ON public.admin_upload_open_proofs TO service_role;
ALTER TABLE public.admin_upload_open_proofs ENABLE ROW LEVEL SECURITY;
-- No client policies: proof use cannot be forged by browser roles.

CREATE FUNCTION public.audit_configuration_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE before_value jsonb; after_value jsonb; config_name text;
  reason text:=nullif(btrim(current_setting('app.config_reason',true)),'');
  event_id bigint; recipient text;
BEGIN
  IF TG_TABLE_NAME='engine_settings' THEN
    config_name:=CASE WHEN TG_OP='DELETE' THEN OLD.key ELSE NEW.key END;
    before_value:=CASE WHEN TG_OP='INSERT' THEN NULL ELSE OLD.value END;
    after_value:=CASE WHEN TG_OP='DELETE' THEN NULL ELSE NEW.value END;
  ELSE
    config_name:=CASE WHEN TG_OP='DELETE' THEN OLD.flag ELSE NEW.flag END;
    before_value:=CASE WHEN TG_OP='INSERT' THEN NULL ELSE jsonb_build_object('enabled',OLD.enabled,'rollout_percent',OLD.rollout_percent,'organization_allow_list',OLD.organization_allow_list) END;
    after_value:=CASE WHEN TG_OP='DELETE' THEN NULL ELSE jsonb_build_object('enabled',NEW.enabled,'rollout_percent',NEW.rollout_percent,'organization_allow_list',NEW.organization_allow_list) END;
  END IF;
  IF before_value IS NOT DISTINCT FROM after_value THEN RETURN NULL; END IF;
  IF reason IS NULL OR char_length(reason)>500 THEN RAISE EXCEPTION 'CONFIG_REASON_REQUIRED'; END IF;
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'CONFIG_ATTRIBUTED_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
  PERFORM public.require_admin();
  PERFORM public.security_require_step_up();
  IF TG_TABLE_NAME='engine_settings' AND config_name='uploads.accept_real'
    AND after_value='true'::jsonb AND before_value IS DISTINCT FROM 'true'::jsonb
    AND current_setting('app.upload_open_checked',true) IS DISTINCT FROM 'yes'
    THEN RAISE EXCEPTION 'UPLOAD_READINESS_REQUIRED'; END IF;
  -- Audit action is already SHA-256 covered; historical hashes stay unchanged.
  -- Secrets are not configuration audit data: redact sensitive names, never email values/reasons.
  IF config_name ~* '(secret|password|token|credential|api[._-]?key)' THEN
    before_value:=jsonb_build_object('redacted',true,'present',before_value IS NOT NULL);
    after_value:=jsonb_build_object('redacted',true,'present',after_value IS NOT NULL);
  END IF;
  INSERT INTO public.audit_log(actor_id,action,entity)
  VALUES(auth.uid(),'configuration_change:'||jsonb_build_object('name',config_name,'before',before_value,'after',after_value,'actor',auth.uid(),'reason',reason)::text,TG_TABLE_NAME)
  RETURNING id INTO event_id;
  IF TG_TABLE_NAME='engine_settings' AND config_name='uploads.accept_real'
    AND after_value='true'::jsonb AND before_value IS DISTINCT FROM 'true'::jsonb THEN
    FOR recipient IN SELECT public.admin_emails() LOOP
      PERFORM public.queue_email('00000000-0000-0000-0000-000000000001','admin_alert',
        jsonb_build_object('title','Real uploads enabled','message','An administrator enabled real uploads after confirming BAAs and legal approval. Review the activity log.'),
        'uploads-open:'||event_id||':'||recipient,recipient);
    END LOOP;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.audit_configuration_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER audit_configuration_change AFTER INSERT OR UPDATE OR DELETE ON public.engine_settings FOR EACH ROW EXECUTE FUNCTION public.audit_configuration_change();
CREATE TRIGGER audit_configuration_change AFTER INSERT OR UPDATE OR DELETE ON public.feature_flags FOR EACH ROW EXECUTE FUNCTION public.audit_configuration_change();

CREATE FUNCTION public.admin_set_setting_reviewed(p_key text,p_value jsonb,p_reason text,
  p_baas_signed boolean DEFAULT false,p_legal_approved boolean DEFAULT false,p_verified_after timestamptz DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE before_value jsonb; proof record;
BEGIN
  PERFORM public.require_admin();
  PERFORM public.security_require_step_up();
  PERFORM pg_advisory_xact_lock(hashtext('configuration:'||p_key));
  SELECT value INTO before_value FROM engine_settings WHERE key=p_key FOR UPDATE;
  IF p_key='uploads.accept_real' AND p_value NOT IN ('true'::jsonb,'false'::jsonb) THEN RAISE EXCEPTION 'UPLOAD_BOOLEAN_REQUIRED'; END IF;
  IF p_key='uploads.accept_real' AND p_value='false'::jsonb AND nullif(btrim(p_reason),'') IS NULL THEN
    p_reason:='Emergency closure of real uploads';
  END IF;
  IF nullif(btrim(p_reason),'') IS NULL OR char_length(btrim(p_reason))>500 THEN RAISE EXCEPTION 'CONFIG_REASON_REQUIRED'; END IF;
  IF p_key='uploads.accept_real' AND p_value='true'::jsonb AND before_value IS DISTINCT FROM 'true'::jsonb THEN
    IF p_baas_signed IS DISTINCT FROM true OR p_legal_approved IS DISTINCT FROM true THEN RAISE EXCEPTION 'UPLOAD_READINESS_REQUIRED'; END IF;
    SELECT session_id,verified_at INTO proof FROM security_session_proofs
      WHERE session_id=nullif(auth.jwt()->>'session_id','')::uuid AND user_id=auth.uid()
        AND verification_method='mfa' AND verified_at>now()-interval '5 minutes'
        AND p_verified_after IS NOT NULL AND verified_at>=p_verified_after
      ORDER BY verified_at DESC LIMIT 1;
    IF NOT FOUND THEN RAISE EXCEPTION 'FRESH_AUTHENTICATOR_REQUIRED' USING ERRCODE='42501'; END IF;
    INSERT INTO admin_upload_open_proofs(session_id,verified_at) VALUES(proof.session_id,proof.verified_at)
      ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RAISE EXCEPTION 'AUTHENTICATOR_PROOF_ALREADY_USED' USING ERRCODE='42501'; END IF;
    PERFORM set_config('app.upload_open_checked','yes',true);
  END IF;
  PERFORM set_config('app.config_reason',btrim(p_reason),true);
  PERFORM public.admin_set_setting(p_key,p_value);
  PERFORM set_config('app.config_reason','',true);
  PERFORM set_config('app.upload_open_checked','',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_set_setting_reviewed(text,jsonb,text,boolean,boolean,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_set_setting_reviewed(text,jsonb,text,boolean,boolean,timestamptz) TO authenticated;

CREATE FUNCTION public.admin_save_feature_flag_reviewed(p_flag text,p_enabled boolean,p_rollout integer,p_allow uuid[],p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM public.require_admin(); PERFORM public.security_require_step_up();
  IF nullif(btrim(p_reason),'') IS NULL OR char_length(btrim(p_reason))>500 THEN RAISE EXCEPTION 'CONFIG_REASON_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('flag:'||p_flag));
  PERFORM set_config('app.config_reason',btrim(p_reason),true);
  PERFORM public.admin_save_feature_flag(p_flag,p_enabled,p_rollout,p_allow);
  PERFORM set_config('app.config_reason','',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_save_feature_flag_reviewed(text,boolean,integer,uuid[],text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_save_feature_flag_reviewed(text,boolean,integer,uuid[],text) TO authenticated;
-- No reasonless browser bypass. The original implementations remain available to the wrappers.
REVOKE EXECUTE ON FUNCTION public.admin_set_setting(text,jsonb),public.admin_save_feature_flag(text,boolean,integer,uuid[]) FROM authenticated,anon,PUBLIC;