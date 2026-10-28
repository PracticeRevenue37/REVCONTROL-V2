ALTER TABLE public.security_events ADD COLUMN IF NOT EXISTS user_id uuid;

CREATE TABLE public.mfa_reset_approvals (
  user_id uuid PRIMARY KEY,
  approved_by uuid NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 minutes'
);
GRANT ALL ON public.mfa_reset_approvals TO service_role;
ALTER TABLE public.mfa_reset_approvals ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.staff_mfa_state (
  user_id uuid PRIMARY KEY,
  had_verified boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.staff_mfa_state TO service_role;
ALTER TABLE public.staff_mfa_state ENABLE ROW LEVEL SECURITY;

-- Detects staff whose verified authenticator disappeared without an approved admin reset.
CREATE OR REPLACE FUNCTION public.check_staff_mfa_removals()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'auth' AS $$
DECLARE r record; n integer := 0;
BEGIN
  DELETE FROM public.mfa_reset_approvals WHERE expires_at < now();
  FOR r IN
    SELECT p.id,
           EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = p.id AND f.status = 'verified') AS has_f,
           COALESCE(s.had_verified, false) AS had_f
      FROM public.profiles p LEFT JOIN public.staff_mfa_state s ON s.user_id = p.id
     WHERE p.role IN ('admin','coder','sales')
  LOOP
    IF r.has_f THEN
      INSERT INTO public.staff_mfa_state(user_id, had_verified, updated_at) VALUES (r.id, true, now())
        ON CONFLICT (user_id) DO UPDATE SET had_verified = true, updated_at = now() WHERE NOT staff_mfa_state.had_verified;
    ELSIF r.had_f THEN
      UPDATE public.staff_mfa_state SET had_verified = false, updated_at = now() WHERE user_id = r.id;
      IF NOT EXISTS (SELECT 1 FROM public.mfa_reset_approvals a WHERE a.user_id = r.id AND a.expires_at > now()) THEN
        INSERT INTO public.security_events(kind, user_id) VALUES ('staff_mfa_removal_blocked', r.id);
        PERFORM public.mfa_end_all_sessions(r.id);
        n := n + 1;
      END IF;
    END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.check_staff_mfa_removals() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_staff_mfa_removals() TO service_role;

CREATE OR REPLACE FUNCTION public.admin_alerts_for_job()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  select coalesce(jsonb_agg(a), '[]') from (
    select 'failed_run' as kind, format('%s audit run failed (%s)', o.name, r.id) as message, r.created_at as at
      from audit_runs r join organizations o on o.id = r.org_id where r.status = 'failed' and r.created_at > now() - interval '7 days'
    union all
    select 'reference_refresh', format('Reference refresh failed: %s', dataset), loaded_at from ref_datasets where status = 'failed'
    union all
    select 'reference_overdue', format('Reference data overdue: %s', string_agg(s.dataset, ', ' order by s.dataset)), now()
      from public.ref_due_status() s where s.state = 'overdue' having count(*) > 0
    union all
    select 'crm_failures', format('%s CRM sync failures in the last hour', count(*)), max(at) from crm_sync_log
      where status = 'failed' and at > now() - interval '1 hour' having count(*) > 3
    union all
    select 'exclusion_review', format('%s exclusion match(es) waiting for review', count(*)), max(checked_at) from exclusion_checks
      where result in ('possible_match','confirmed_match') and review_decision is null having count(*) > 0
    union all
    select 'qa_backlog', format('%s encounter(s) in the QA queue for more than 2 business days', count(*)), min(r.created_at)
      from sample_encounters e join audit_runs r on r.id = e.run_id
      where e.review_status in ('ai_done','ai_failed') and r.status in ('running','qa_pending')
        and (select count(*) from generate_series(r.created_at::date + 1, current_date, interval '1 day') d
             where extract(isodow from d) < 6) > 2
      having count(*) > 0
    union all
    select 'deletion_request', format('Deletion request from %s', o.name), d.created_at
      from deletion_requests d join organizations o on o.id = d.org_id where d.status = 'pending'
    union all
    select 'staff_mfa_removal_blocked', format('Staff MFA removal blocked: %s (signed out everywhere, must set up again)', coalesce(p.full_name, 'staff user')), e.created_at
      from security_events e left join profiles p on p.id = e.user_id
      where e.kind = 'staff_mfa_removal_blocked' and e.created_at > now() - interval '7 days'
  ) a
$function$;