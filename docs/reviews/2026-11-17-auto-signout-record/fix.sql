-- PROPOSAL ONLY - not applied. Server-side record of each automatic sign-out.
-- Stores a fixed reason code and time; no email, name, IP, device or free text.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE public.security_auto_signouts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     uuid NOT NULL,            -- account id only (no foreign key, no personal fields)
  session_id  uuid,                     -- from the caller's token; lets one session record a reason once
  reason      text NOT NULL CHECK (reason IN ('idle_timeout','absolute_12h','session_invalid','check_errors','activity_refused')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, reason)
);
REVOKE ALL ON TABLE public.security_auto_signouts FROM PUBLIC, anon, authenticated, sandbox_exec;
GRANT ALL ON TABLE public.security_auto_signouts TO service_role;
ALTER TABLE public.security_auto_signouts ENABLE ROW LEVEL SECURITY;
-- No policies: nobody reads or writes the table directly through the API.

-- The only write path: records the caller's own sign-out, taken from their token.
CREATE OR REPLACE FUNCTION public.security_record_auto_signout(p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sid uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not signed in' USING ERRCODE = '42501';
  END IF;
  IF p_reason NOT IN ('idle_timeout','absolute_12h','session_invalid','check_errors','activity_refused') THEN
    RAISE EXCEPTION 'Unknown reason' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.security_auto_signouts (user_id, session_id, reason)
  VALUES (v_uid, v_sid, p_reason)
  ON CONFLICT (session_id, reason) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.security_record_auto_signout(text) FROM PUBLIC, anon, authenticated, sandbox_exec;
GRANT EXECUTE ON FUNCTION public.security_record_auto_signout(text) TO authenticated, service_role;

COMMIT;
