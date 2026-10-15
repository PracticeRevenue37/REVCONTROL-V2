CREATE TABLE public.mfa_pending_setups (
  user_id uuid PRIMARY KEY,
  factor_id uuid NOT NULL,
  payload_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
GRANT ALL ON public.mfa_pending_setups TO service_role;
ALTER TABLE public.mfa_pending_setups ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.mfa_recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mfa_recovery_codes_user_idx ON public.mfa_recovery_codes(user_id);
GRANT ALL ON public.mfa_recovery_codes TO service_role;
ALTER TABLE public.mfa_recovery_codes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.mfa_end_all_sessions(p_user uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE n integer;
BEGIN
  INSERT INTO public.security_revoked_sessions(session_id, user_id, revoked_at)
    SELECT s.id, s.user_id, now() FROM auth.sessions s WHERE s.user_id = p_user
    ON CONFLICT DO NOTHING;
  DELETE FROM auth.sessions WHERE user_id = p_user;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.mfa_end_all_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mfa_end_all_sessions(uuid) TO service_role;