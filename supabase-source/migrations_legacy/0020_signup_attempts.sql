-- 0020: public signup rate limiting (PRD section 15).
-- Stores only a salted SHA-256 hash of the caller IP, never the raw IP.
-- RLS on with no client policies: only the server (service role) can read/write.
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

-- Rollback: DROP TABLE public.signup_attempts;
