-- REVIEW ONLY / UNTESTED. New idle enforcement requires migration + paired app rollout.
-- Existing RLS policies remain byte-identical; they already call security_session_valid().
CREATE TABLE public.security_session_activity (
 session_id uuid PRIMARY KEY, user_id uuid NOT NULL,
 last_active_at timestamptz NOT NULL
);
REVOKE ALL ON public.security_session_activity FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.security_session_activity TO service_role;
ALTER TABLE public.security_session_activity ENABLE ROW LEVEL SECURITY;
-- No client table policies. Only verified RPC may update activity; no client timestamp accepted.

CREATE OR REPLACE FUNCTION public.security_session_valid()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(
  SELECT 1 FROM auth.sessions s
  LEFT JOIN public.security_session_activity a ON a.session_id=s.id AND a.user_id=s.user_id
  WHERE s.id=nullif(auth.jwt()->>'session_id','')::uuid AND s.user_id=auth.uid()
  AND s.created_at>now()-interval '12 hours'
  AND (s.not_after IS NULL OR s.not_after>now())
  AND NOT EXISTS(SELECT 1 FROM public.security_revoked_sessions r WHERE r.session_id=s.id)
  AND coalesce(a.last_active_at,s.created_at)>now()-
   CASE WHEN public.current_app_role() IN ('admin','coder','sales') THEN interval '15 minutes' ELSE interval '60 minutes' END
 );
$$;
-- Preserve current security_session_valid owner and ACL; CREATE OR REPLACE does not widen them.

CREATE OR REPLACE FUNCTION public.security_note_activity()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sid uuid:=nullif(auth.jwt()->>'session_id','')::uuid;
BEGIN
 IF sid IS NULL OR auth.uid() IS NULL OR NOT public.security_session_valid() THEN
  RAISE EXCEPTION 'Please sign in again.' USING ERRCODE='42501';
 END IF;
 -- Only own signed session; expired sessions cannot be revived.
 INSERT INTO public.security_session_activity(session_id,user_id,last_active_at)
 VALUES(sid,auth.uid(),now())
 ON CONFLICT(session_id) DO UPDATE SET last_active_at=excluded.last_active_at
 WHERE security_session_activity.user_id=excluded.user_id;
END $$;
REVOKE ALL ON FUNCTION public.security_note_activity() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.security_note_activity() TO authenticated;
-- Existing sessions without activity expire from their original session start, not rollout time.
-- Initialize on successful new login and publish the paired event-driven activity reporter first.
