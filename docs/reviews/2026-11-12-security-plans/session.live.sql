-- REVIEW ONLY. Live catalog capture 2026-11-12, Fiza 10:46 UTC request. NOT APPLIED.
CREATE OR REPLACE FUNCTION public.security_session_valid()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=nullif(auth.jwt()->>'session_id','')::uuid AND s.user_id=auth.uid() AND s.created_at>now()-interval '12 hours' AND (s.not_after IS NULL OR s.not_after>now()) AND NOT EXISTS(SELECT 1 FROM security_revoked_sessions r WHERE r.session_id=s.id));
$function$
;
-- ACL preserved by CREATE OR REPLACE: {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
