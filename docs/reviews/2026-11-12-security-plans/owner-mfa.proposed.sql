-- REVIEW ONLY. Live catalog capture 2026-11-12, Fiza 10:46 UTC request. NOT APPLIED.
-- Paired app rollout REQUIRED: setup/sign-in challenge must remain usable at aal1.
BEGIN;
INSERT INTO public.engine_settings(key,value) VALUES('security.require_owner_mfa','false'::jsonb)
 ON CONFLICT(key) DO NOTHING;
CREATE OR REPLACE FUNCTION public.security_session_valid()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=nullif(auth.jwt()->>'session_id','')::uuid AND s.user_id=auth.uid() AND s.created_at>now()-interval '12 hours' AND (s.not_after IS NULL OR s.not_after>now()) AND NOT EXISTS(SELECT 1 FROM security_revoked_sessions r WHERE r.session_id=s.id) AND (
  NOT coalesce((SELECT value = 'true'::jsonb FROM public.engine_settings
                WHERE key = 'security.require_owner_mfa'), false)
  OR public.current_app_role() IS DISTINCT FROM 'practice_owner'::public.app_role
  OR coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
 ));
$function$
;
COMMIT;
-- Use existing admin_set_setting with boolean validation/fresh verification/audit to enable later.
-- Never enable as part of migration.
