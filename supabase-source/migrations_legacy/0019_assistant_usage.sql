-- 0019: Audit Guide usage limits (40 messages per user per hour).
-- Stores only usage numbers, never message text or images.
-- RLS on with no client policies: only the server (service role) can read/write.
CREATE TABLE IF NOT EXISTS public.assistant_usage (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  input_tokens integer,
  output_tokens integer,
  had_image boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS assistant_usage_user_time_idx ON public.assistant_usage (user_id, created_at DESC);
REVOKE ALL ON public.assistant_usage FROM anon, authenticated;
GRANT ALL ON public.assistant_usage TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.assistant_usage_id_seq TO service_role;
ALTER TABLE public.assistant_usage ENABLE ROW LEVEL SECURITY;

-- Rollback: DROP TABLE public.assistant_usage;
