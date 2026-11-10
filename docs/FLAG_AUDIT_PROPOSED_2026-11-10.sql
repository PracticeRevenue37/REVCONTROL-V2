-- PROPOSED ONLY: fresh backup + exact SQL go + disposable checks required.
-- Objects: public.admin_save_feature_flag only; no tables, grants or RLS changes.
-- Existing hash-chain trigger processes the bounded action string; no patient data.
BEGIN;
CREATE OR REPLACE FUNCTION public.admin_save_feature_flag(p_flag text,p_enabled boolean,p_rollout integer,p_allow uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE before_state jsonb; after_state jsonb;
BEGIN
 PERFORM public.security_require_step_up();
 IF NOT(public.is_admin() AND public.internal_aal_ok()) THEN
  RAISE EXCEPTION 'Forbidden' USING errcode='42501';
 END IF;
 IF p_flag IS NULL OR p_flag !~ '^[a-z][a-z0-9_]{0,63}$' OR p_enabled IS NULL
    OR p_rollout IS NULL OR p_rollout<0 OR p_rollout>100 THEN
  RAISE EXCEPTION 'Invalid flag configuration' USING errcode='22023';
 END IF;
 IF cardinality(p_allow)>1000 OR EXISTS(SELECT 1 FROM unnest(p_allow) o WHERE NOT EXISTS(SELECT 1 FROM organizations WHERE id=o)) THEN
  RAISE EXCEPTION 'Invalid allow list';
 END IF;
 -- Same-flag lock covers absent rows as well as updates; distinct flags remain independent.
 PERFORM pg_advisory_xact_lock(hashtextextended('feature_flag:'||p_flag,0));
 SELECT jsonb_build_object('enabled',enabled,'rollout',rollout_percent,
   'allow_count',cardinality(organization_allow_list)) INTO before_state
 FROM feature_flags WHERE flag=p_flag;
 INSERT INTO feature_flags(flag,enabled,rollout_percent,organization_allow_list)
 VALUES(p_flag,p_enabled,p_rollout,coalesce(p_allow,'{}'))
 ON CONFLICT(flag) DO UPDATE SET enabled=excluded.enabled,
 rollout_percent=excluded.rollout_percent,organization_allow_list=excluded.organization_allow_list,updated_at=now();
 after_state:=jsonb_build_object('enabled',p_enabled,'rollout',p_rollout,
   'allow_count',cardinality(coalesce(p_allow,'{}')));
 INSERT INTO audit_log(actor_id,action,entity)
 VALUES(auth.uid(),'feature_flag_saved:'||p_flag||':'||jsonb_build_object('before',before_state,'after',after_state)::text,'feature_flags');
END $function$;
COMMIT;
-- Checks: fresh authenticator required; other roles refused; same-row concurrency;
-- only selected flag changes; log flag/before/after and valid hash-chain; no PHI.
-- No application here. The matching rollback is in FLAG_AUDIT_ROLLBACK_2026-11-10.sql.