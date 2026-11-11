-- REVIEW ONLY. Not a registered migration; no historical token estimates/backfill.
-- Each outgoing summary transport attempt reserves a row before making the call.
CREATE TABLE public.ai_summary_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.audit_runs(id) ON DELETE RESTRICT,
  model text NOT NULL CHECK (char_length(model) BETWEEN 1 AND 120),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'started'
    CHECK (status IN ('started', 'response', 'failed')),
  http_status integer CHECK (http_status BETWEEN 100 AND 599),
  input_tokens bigint CHECK (input_tokens >= 0),
  output_tokens bigint CHECK (output_tokens >= 0),
  duration_ms bigint CHECK (duration_ms >= 0),
  error_code text CHECK (error_code ~ '^[A-Z0-9_]{1,40}$'),
  CHECK (finished_at IS NULL OR finished_at >= started_at),
  CHECK ((status = 'started' AND finished_at IS NULL) OR
         (status <> 'started' AND finished_at IS NOT NULL)),
  CHECK ((input_tokens IS NULL) = (output_tokens IS NULL))
);
GRANT ALL ON public.ai_summary_calls TO service_role;
ALTER TABLE public.ai_summary_calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY ai_summary_calls_service ON public.ai_summary_calls
  FOR ALL TO service_role USING (true) WITH CHECK (true);
-- No PUBLIC/anon/authenticated grants: verified admin endpoint returns aggregates only.
CREATE INDEX ai_summary_calls_run_started_idx
  ON public.ai_summary_calls (run_id, started_at);
COMMENT ON TABLE public.ai_summary_calls IS
  'Server-only summary transport usage; no prompts, PHI or response contents. Missing usage is unknown, never estimated.';