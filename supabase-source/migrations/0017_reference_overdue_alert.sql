-- 0021: reference data refresh schedule (PRD 14.4) and the "reference_overdue" admin alert.
-- Next refresh date is worked out from ref_datasets.loaded_at:
--   quarterly (Jan/Apr/Jul/Oct 1): ncci_ptp, ncci_mue, carc_rarc, hcpcs, lcd
--   yearly + mid-year (Jan 1, Jul 1): mpfs
--   yearly (Jan 1): em_benchmarks;  yearly (Oct 1): icd10
--   monthly (1st): leie
-- State: overdue when today is past the next refresh date; due_soon within 14 days of it.

CREATE OR REPLACE FUNCTION public.ref_next_due(p_dataset text, p_loaded timestamptz)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  select case
    when p_loaded is null then null
    when p_dataset = 'leie' then (date_trunc('month', p_loaded) + interval '1 month')::date
    when p_dataset in ('ncci_ptp','ncci_mue','carc_rarc','hcpcs','lcd') then (date_trunc('quarter', p_loaded) + interval '3 months')::date
    when p_dataset = 'mpfs' then (date_trunc('year', p_loaded) + case when extract(month from p_loaded) < 7 then interval '6 months' else interval '12 months' end)::date
    when p_dataset = 'em_benchmarks' then (date_trunc('year', p_loaded) + interval '1 year')::date
    when p_dataset = 'icd10' then (date_trunc('year', p_loaded - interval '9 months') + interval '1 year 9 months')::date
    else null end
$$;

-- Security invoker: RLS on ref_datasets decides who can read it.
CREATE OR REPLACE FUNCTION public.ref_due_status()
RETURNS TABLE(dataset text, loaded_at timestamptz, next_due date, state text)
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  select d.dataset, d.loaded_at, n.next_due,
         case when d.loaded_at is null then 'overdue'
              when n.next_due is null then 'up_to_date'
              when current_date > n.next_due then 'overdue'
              when current_date >= n.next_due - 14 then 'due_soon'
              else 'up_to_date' end
  from ref_datasets d cross join lateral (select public.ref_next_due(d.dataset, d.loaded_at) as next_due) n
  order by d.dataset
$$;
REVOKE ALL ON FUNCTION public.ref_due_status() FROM anon;
GRANT EXECUTE ON FUNCTION public.ref_due_status() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_alerts_for_job()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  ) a
$function$;

-- Rollback: re-create admin_alerts_for_job from 0013 without the reference_overdue branch;
-- DROP FUNCTION public.ref_due_status(); DROP FUNCTION public.ref_next_due(text, timestamptz);
