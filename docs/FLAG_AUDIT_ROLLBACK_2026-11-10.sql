-- Exact read-only captured definition on 10 Nov; preserves function ACL.
-- Rehearse against disposable DB before approving application. Never erase log rows.
BEGIN;
CREATE OR REPLACE FUNCTION public.admin_save_feature_flag(p_flag text, p_enabled boolean, p_rollout integer, p_allow uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN PERFORM public.security_require_step_up(); IF NOT(public.is_admin() AND public.internal_aal_ok()) THEN RAISE EXCEPTION 'Forbidden' USING errcode='42501'; END IF; IF cardinality(p_allow)>1000 OR EXISTS(SELECT 1 FROM unnest(p_allow) o WHERE NOT EXISTS(SELECT 1 FROM organizations WHERE id=o)) THEN RAISE EXCEPTION 'Invalid allow list'; END IF; INSERT INTO feature_flags(flag,enabled,rollout_percent,organization_allow_list) VALUES(p_flag,p_enabled,p_rollout,coalesce(p_allow,'{}')) ON CONFLICT(flag) DO UPDATE SET enabled=excluded.enabled,rollout_percent=excluded.rollout_percent,organization_allow_list=excluded.organization_allow_list,updated_at=now(); INSERT INTO audit_log(actor_id,action,entity) VALUES(auth.uid(),'feature_flag_saved','feature_flags'); END $function$;
COMMIT;