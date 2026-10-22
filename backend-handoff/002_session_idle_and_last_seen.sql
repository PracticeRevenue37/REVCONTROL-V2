-- Items 2 and 3: server-side idle timeout (60 min practice / 15 min internal) and throttled "last seen".
CREATE TABLE IF NOT EXISTS public.session_activity (
  session_id uuid PRIMARY KEY, user_id uuid NOT NULL, last_seen timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.session_activity TO authenticated;
GRANT ALL ON public.session_activity TO service_role;
ALTER TABLE public.session_activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own sessions" ON public.session_activity FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Called by the app on activity; writes at most once every 5 minutes per session.
CREATE OR REPLACE FUNCTION public.security_touch_session() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid := (auth.jwt()->>'session_id')::uuid;
BEGIN
  IF sid IS NULL THEN RETURN; END IF;
  INSERT INTO session_activity(session_id, user_id) VALUES (sid, auth.uid())
  ON CONFLICT (session_id) DO UPDATE SET last_seen = now()
  WHERE session_activity.last_seen < now() - interval '5 minutes';
END $$;
GRANT EXECUTE ON FUNCTION public.security_touch_session() TO authenticated;

-- Idle check used by security_session_valid(): add this condition to the existing function.
CREATE OR REPLACE FUNCTION public.security_session_idle_ok() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT last_seen > now() - CASE WHEN public.is_internal_reviewer() OR public.is_admin()
      THEN interval '20 minutes' ELSE interval '65 minutes' END  -- policy + 5-min write throttle
    FROM session_activity WHERE session_id = (auth.jwt()->>'session_id')::uuid), true) $$;
GRANT EXECUTE ON FUNCTION public.security_session_idle_ok() TO authenticated;
-- Then: have security_active_sessions() return session_activity.last_seen as last_seen,
-- and AND security_session_idle_ok() into security_session_valid().
