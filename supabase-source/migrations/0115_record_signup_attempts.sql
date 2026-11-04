-- Records the signup rate-limit table in the migration history. It already exists live (created outside this
-- history), so every statement is idempotent; fresh databases built from the copy now get it in journal order.
CREATE TABLE IF NOT EXISTS public.signup_attempts (
  id bigserial PRIMARY KEY,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS signup_attempts_ip_time_idx ON public.signup_attempts (ip_hash, created_at DESC);
REVOKE ALL ON public.signup_attempts FROM anon, authenticated;
GRANT ALL ON public.signup_attempts TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.signup_attempts_id_seq TO service_role;
ALTER TABLE public.signup_attempts ENABLE ROW LEVEL SECURITY;