-- PROPOSAL ONLY. Do not run until backup confirmed and Fiza gives go.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $guard$
BEGIN
 IF md5(pg_get_functiondef('public.monitoring_review_reason(uuid)'::regprocedure)) <> 'b2294f9d475f8dcd2ca87dea4ad61814' THEN
  RAISE EXCEPTION 'Definition drift: stop and re-review monitoring_review_reason';
 END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.monitoring_review_reason(p_run uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare run record; v_parts text[] := '{}'; v_score int; a record;
begin
  select id, org_id, monitoring_month, data_quality, monitoring_review_cleared_at into run from audit_runs where id = p_run;
  if run.id is null or run.monitoring_month is null or run.monitoring_review_cleared_at is not null then return null; end if;
  -- GET/RLS checks use saved results; write-capable publication paths still recompute.
  if current_setting('transaction_read_only') = 'off' then
  perform public.monitoring_compute_metrics(run.org_id, run.monitoring_month);
  perform public.monitoring_detect(run.org_id, run.monitoring_month);
  end if;
  for a in select metric, payer_name from monitoring_alerts
            where org_id = run.org_id and month = run.monitoring_month and severity = 'high' order by metric, payer_name nulls first loop
    v_parts := v_parts || ('High alert: ' || public.monitoring_metric_label(a.metric) || coalesce(' · ' || a.payer_name, ''));
  end loop;
  v_score := nullif(run.data_quality->>'score', '')::int;
  if v_score is not null and v_score < 90 then v_parts := v_parts || ('Data quality ' || v_score || '/100'); end if;
  return nullif(array_to_string(v_parts, '; '), '');
end $function$
;
DO $postcheck$
BEGIN
 IF md5(pg_get_functiondef('public.monitoring_review_reason(uuid)'::regprocedure)) <> 'aea14acb218812973cb984219245884f' THEN
  RAISE EXCEPTION 'Postcheck failed: definition differs';
 END IF;
 IF has_function_privilege('anon','public.monitoring_review_reason(uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.monitoring_review_reason(uuid)','EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected permission drift: stop';
 END IF;
END $postcheck$;
COMMIT;
