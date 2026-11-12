-- REVIEW ONLY / UNTESTED. Pair with event-driven app reporter; not standalone rollout.
BEGIN;
CREATE TABLE public.security_session_activity (
 session_id uuid PRIMARY KEY, user_id uuid NOT NULL, last_active_at timestamptz NOT NULL
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.security_session_activity TO service_role;
REVOKE ALL ON public.security_session_activity FROM PUBLIC,anon,authenticated;
ALTER TABLE public.security_session_activity ENABLE ROW LEVEL SECURITY;
-- No client table policies: authenticated activity writes only through the verified RPC.
CREATE OR REPLACE FUNCTION public.security_session_valid()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=nullif(auth.jwt()->>'session_id','')::uuid AND s.user_id=auth.uid() AND s.created_at>now()-interval '12 hours' AND (s.not_after IS NULL OR s.not_after>now()) AND NOT EXISTS(SELECT 1 FROM security_revoked_sessions r WHERE r.session_id=s.id) AND coalesce((SELECT a.last_active_at FROM public.security_session_activity a
 WHERE a.session_id=s.id AND a.user_id=s.user_id),s.created_at) > now() -
 CASE WHEN public.current_app_role() IN ('admin','coder','sales')
 THEN interval '15 minutes' ELSE interval '60 minutes' END);
$function$
;
CREATE FUNCTION public.security_note_activity()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sid uuid:=nullif(auth.jwt()->>'session_id','')::uuid;
BEGIN
 IF sid IS NULL OR auth.uid() IS NULL OR NOT public.security_session_valid() THEN
  RAISE EXCEPTION 'Please sign in again.' USING ERRCODE='42501';
 END IF;
 INSERT INTO public.security_session_activity(session_id,user_id,last_active_at)
 VALUES(sid,auth.uid(),now())
 ON CONFLICT(session_id) DO UPDATE SET last_active_at=excluded.last_active_at
 WHERE security_session_activity.user_id=excluded.user_id
 AND security_session_activity.last_active_at <= now()-interval '60 seconds';
END $$;
REVOKE ALL ON FUNCTION public.security_note_activity() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.security_note_activity() TO authenticated;
COMMIT;
-- First genuine input writes initial activity, not background sign-in or token refresh.
-- Existing unrecorded sessions use creation time; stale ones must sign in again.
-- This variant is built from today's original; combine owner-MFA clause before deployment
-- if both are approved, rather than overwrite either security check.
