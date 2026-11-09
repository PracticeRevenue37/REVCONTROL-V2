-- REVIEW ONLY. Database definitions read 2026-11-09 15:57 UTC.

-- Captured definitions match these applied source migrations; only formatting differs.

-- All four current ACLs: postgres + service_role EXECUTE; no other grants.

-- All engine_settings ai.% rows absent at 16:01 UTC; only retirement key is added by proposal.

-- Preserves future unrelated AI settings. Does not delete new tables/test/approval rows or audit history.

BEGIN;

CREATE OR REPLACE FUNCTION public.qa_promotion_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r prompt_regressions;BEGIN IF TG_OP='UPDATE' AND(NEW.body IS DISTINCT FROM OLD.body OR NEW.model IS DISTINCT FROM OLD.model OR NEW.task IS DISTINCT FROM OLD.task) THEN RAISE EXCEPTION 'Create a new prompt version instead of editing';END IF;IF NEW.task='chart_review' AND NEW.is_active AND(TG_OP='INSERT' OR NOT OLD.is_active) THEN SELECT * INTO r FROM prompt_regressions WHERE prompt_version_id=NEW.id ORDER BY created_at DESC,id DESC LIMIT 1;IF r.id IS NULL OR r.prompt_fingerprint IS DISTINCT FROM qa_prompt_fingerprint(NEW.body,NEW.model) OR r.fixture_hash IS DISTINCT FROM '2b50c1500aeecc7369f9b6a4bfcb4bee9357ceccdff6efa7f87d687d8845f825' OR r.scorer_version IS DISTINCT FROM 'exact-procedure-v2' OR r.status<>'complete' OR NOT qa_regression_pass(r.em_correct,r.em_total,r.procedure_correct,r.procedure_total,r.failed_cases) THEN RAISE EXCEPTION 'Regression required: E/M 90%% and procedures 95%%, complete current fixture';END IF;END IF;RETURN NEW;END $$;

REVOKE ALL ON FUNCTION public.qa_promotion_guard() FROM PUBLIC,anon,authenticated;

GRANT EXECUTE ON FUNCTION public.qa_promotion_guard() TO service_role;

CREATE OR REPLACE FUNCTION public.ai_model_retirements()
 RETURNS TABLE(model text, retire_on date, tasks text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  with dates as (
    select key as model, value::date as retire_on
    from jsonb_each_text(coalesce((select value from engine_settings where key = 'ai.model_retirements'),
                                  '{"claude-sonnet-4-5":"2026-11-30","claude-sonnet-5":"2027-06-30"}'::jsonb))
  ), uses as (
    select p.model, case p.task when 'narrative' then 'report summary' when 'chart_review' then 'chart review' else p.task end as task
      from prompt_versions p where p.is_active
    union all
    select key, value from jsonb_each_text(coalesce((select value from engine_settings where key = 'ai.gateway_models'),
                                                    '{"claude-sonnet-5":"Audit Guide, appeal letters"}'::jsonb))
  )
  select d.model, d.retire_on, string_agg(distinct u.task, ', ')
  from dates d join uses u on u.model = d.model
  group by d.model, d.retire_on
$function$;

REVOKE ALL ON FUNCTION public.ai_model_retirements() FROM PUBLIC,anon,authenticated;

GRANT EXECUTE ON FUNCTION public.ai_model_retirements() TO service_role;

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
    union all
    select 'staff_mfa_removal_blocked', format('Staff MFA removal blocked: %s (signed out everywhere, must set up again)', coalesce(p.full_name, 'staff user')), e.created_at
      from security_events e left join profiles p on p.id = e.user_id
      where e.kind = 'staff_mfa_removal_blocked' and e.created_at > now() - interval '7 days'
    union all
    select 'ai_model_retiring', format('AI model %s (%s) %s on %s; activate a prompt version with a supported model',
             m.model, m.tasks, case when m.retire_on < current_date then 'was retired' else 'retires' end, to_char(m.retire_on, 'DD Mon YYYY')), now()
      from public.ai_model_retirements() m where m.retire_on <= current_date + 30
  ) a
$function$;

REVOKE ALL ON FUNCTION public.admin_alerts_for_job() FROM PUBLIC,anon,authenticated;

GRANT EXECUTE ON FUNCTION public.admin_alerts_for_job() TO service_role;

CREATE OR REPLACE FUNCTION public.leie_activate(p_version text,p_total integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE v_staged integer; v_rows integer; BEGIN SELECT count(*) INTO v_staged FROM ref_leie_staging WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'; IF v_staged<>p_total THEN RAISE EXCEPTION 'LEIE_INCOMPLETE % of %',v_staged,p_total; END IF; DELETE FROM ref_leie WHERE true; INSERT INTO ref_leie(last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state,version) SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date) last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state,p_version FROM ref_leie_staging WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#' ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST; GET DIAGNOSTICS v_rows=ROW_COUNT; DELETE FROM ref_leie_staging WHERE true; UPDATE ref_datasets SET version=p_version,row_count=v_rows,loaded_at=now(),status='ok',error=NULL,pending_version=NULL,pending_offset=NULL,pending_total=NULL WHERE dataset='leie'; UPDATE ref_reload_runs SET status='ok',row_count=v_rows,finished_at=now(),lease_until=NULL WHERE dataset='leie' AND version=p_version AND status='running'; RETURN v_rows; END $$;

REVOKE ALL ON FUNCTION public.leie_activate(text,integer) FROM PUBLIC,anon,authenticated;

GRANT EXECUTE ON FUNCTION public.leie_activate(text,integer) TO service_role;

DELETE FROM public.engine_settings WHERE key='ai.model_retirements';

COMMIT;
