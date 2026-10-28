-- 0031 Observability (PRD 18.3): admin-readable security events, alert throttling, health snapshot.
-- No audit calculations or engine SQL are touched.

-- security_events: admins may read; only the server (service_role) writes.
-- Roles: admin = SELECT; practice_owner, practice_member, coder, sales = no access.
GRANT SELECT ON public.security_events TO authenticated;
DROP POLICY IF EXISTS "Admins read security events" ON public.security_events;
CREATE POLICY "Admins read security events" ON public.security_events FOR SELECT TO authenticated USING (public.is_admin());
CREATE INDEX IF NOT EXISTS security_events_created_idx ON public.security_events (created_at DESC);

-- One row per alert type; last_sent_at enforces "at most one per type per hour".
-- Service role only (no policies => no access for any signed-in role).
CREATE TABLE public.ops_alert_state (
  kind text PRIMARY KEY,
  last_sent_at timestamptz NOT NULL DEFAULT now(),
  last_detail text
);
GRANT ALL ON public.ops_alert_state TO service_role;
ALTER TABLE public.ops_alert_state ENABLE ROW LEVEL SECURITY;

-- Atomically claims the hourly slot for an alert type. Returns true when this caller may send.
CREATE OR REPLACE FUNCTION public.claim_ops_alert(p_kind text, p_detail text DEFAULT null)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE claimed boolean;
BEGIN
  INSERT INTO ops_alert_state(kind, last_sent_at, last_detail) VALUES (p_kind, now(), left(p_detail, 200))
  ON CONFLICT (kind) DO UPDATE SET last_sent_at = now(), last_detail = left(excluded.last_detail, 200)
    WHERE ops_alert_state.last_sent_at <= now() - interval '1 hour'
  RETURNING true INTO claimed;
  RETURN coalesce(claimed, false);
END $$;
REVOKE ALL ON FUNCTION public.claim_ops_alert(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ops_alert(text, text) TO service_role;

-- Aggregate numbers only (no names, emails or PHI) for /api/health and alert checks.
CREATE OR REPLACE FUNCTION public.ops_health_snapshot()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select jsonb_build_object(
    'queue_waiting', (select count(*) from audit_job_runs where status = 'queued'),
    'queue_running', (select count(*) from audit_job_runs where status = 'running'),
    'queue_stale', (select count(*) from audit_job_runs where status = 'queued' and created_at < now() - interval '15 minutes'),
    'oldest_waiting_seconds', (select coalesce(extract(epoch from now() - min(created_at))::int, 0) from audit_job_runs where status = 'queued'),
    'failed_jobs_1h', (select count(*) from audit_job_runs where status = 'failed' and finished_at > now() - interval '1 hour'),
    'email_sent_24h', (select count(*) from email_outbox where status = 'sent' and created_at > now() - interval '24 hours'),
    'email_failed_24h', (select count(*) from email_outbox where status = 'failed' and created_at > now() - interval '24 hours'),
    'failed_login_peak_1h', (select coalesce(max(c), 0) from (select count(*) c from security_events where kind = 'login_failed' and created_at > now() - interval '1 hour' group by email_hash) x),
    'reference_overdue', (select count(*) from public.ref_due_status() where state = 'overdue'),
    'ai_errors_1h', (select count(*) from audit_log where action like 'ops:ai_%:failed%' and at > now() - interval '1 hour')
  )
$$;
REVOKE ALL ON FUNCTION public.ops_health_snapshot() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ops_health_snapshot() TO service_role;
