-- REVIEW ONLY. Use only against this standalone idle proposal.
BEGIN;
CREATE OR REPLACE FUNCTION public.security_session_valid()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=nullif(auth.jwt()->>'session_id','')::uuid AND s.user_id=auth.uid() AND s.created_at>now()-interval '12 hours' AND (s.not_after IS NULL OR s.not_after>now()) AND NOT EXISTS(SELECT 1 FROM security_revoked_sessions r WHERE r.session_id=s.id));
$function$
;
REVOKE ALL ON FUNCTION public.security_note_activity() FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON FUNCTION public.security_note_activity() IS 'DEPRECATED: idle proposal rolled back';
COMMENT ON TABLE public.security_session_activity IS 'DEPRECATED: retained activity history after idle rollback';
COMMIT;
-- Retains new table/function and activity history; no destructive cleanup.
