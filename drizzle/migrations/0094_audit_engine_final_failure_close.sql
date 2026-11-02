-- Audit queue: when a check uses up its attempts (5-minute limit or error), close it for good so the
-- missing-queue recovery cannot restart it forever, mark the audit failed so a new one can start,
-- and alert admins (count/IDs only, no PHI). Engine rules, findings and dollar math are unchanged.
CREATE OR REPLACE FUNCTION public.audit_alert_engine_problem(p_run uuid, p_engine text, p_final boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_email text; v_msg text; v_key text := 'audit_engine_slow:' || p_run::text || CASE WHEN p_final THEN ':final' ELSE ':retry' END;
BEGIN
  IF NOT public.claim_ops_alert(v_key, p_engine) THEN RETURN; END IF;
  v_msg := format('Audit check "%s" went past its 5-minute limit or failed on audit %s. %s', p_engine, p_run,
    CASE WHEN p_final THEN 'Its retry also failed, so the audit was marked failed. Re-run the check from Admin.' ELSE 'It is being retried once automatically.' END);
  FOR v_email IN SELECT public.admin_emails() LOOP
    PERFORM public.queue_email('00000000-0000-0000-0000-000000000001', 'admin_alert',
      jsonb_build_object('title', 'Audit check taking longer than expected', 'message', v_msg, 'path', '/admin'),
      'ops-alert:' || v_key || ':' || v_email, v_email);
  END LOOP;
  INSERT INTO audit_log (org_id, action, entity, entity_id)
    SELECT org_id, 'ops:alert:failed_audit_run', 'audit_runs', p_run FROM audit_runs WHERE id = p_run;
EXCEPTION WHEN OTHERS THEN NULL;   -- an alert problem must never block the queue
END $$;

CREATE OR REPLACE FUNCTION public.audit_close_failed_engine(p_row uuid, p_error text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE j audit_job_runs;
BEGIN
  SELECT * INTO j FROM audit_job_runs WHERE id = p_row;
  IF j.id IS NULL OR j.kind <> 'engine' THEN RETURN; END IF;
  UPDATE engine_jobs SET status = 'failed', error_code = coalesce(error_code, left(coalesce(p_error, 'ENGINE_FAILED'), 40)),
         error = coalesce(error, CASE WHEN p_error = 'ENGINE_TIMEOUT' THEN 'Stopped after 5 minutes' ELSE 'The check could not finish.' END),
         finished_at = coalesce(finished_at, now())
   WHERE run_id = j.run_id AND engine = j.engine AND status IN ('queued', 'running');
  UPDATE audit_runs SET status = 'failed',
         totals = coalesce(totals, '{}'::jsonb) || jsonb_build_object('failure_reason',
           j.engine || CASE WHEN p_error = 'ENGINE_TIMEOUT' THEN ' timeout' ELSE ' failed' END, 'failed_check', j.engine)
   WHERE id = j.run_id AND status IN ('queued', 'running', 'scoring');
  PERFORM public.audit_alert_engine_problem(j.run_id, j.engine, true);
END $$;

CREATE OR REPLACE FUNCTION public.audit_job_finish(p_row uuid, p_status text, p_error text DEFAULT NULL::text, p_result jsonb DEFAULT NULL::jsonb)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare j audit_job_runs; v_next text; v_id uuid; v_base integer;
begin
  select * into j from audit_job_runs where id = p_row for update;
  if j.id is null or j.status <> 'running' then return 'ignored'; end if;
  if p_status in ('done','skipped') then
    update audit_job_runs set status = p_status, finished_at = now(), error_code = null,
           duration_ms = (extract(epoch from (now() - started_at)) * 1000)::int,
           result = coalesce(p_result, result) where id = p_row;
    if j.msg_id is not null then perform pgmq.delete('audit_jobs', j.msg_id); end if;
    if j.kind = 'prepare' then perform public.enqueue_audit_run(j.run_id);
    elsif j.kind = 'engine' then perform public.audit_try_finalize(j.run_id);
    else
      v_next := case when exists(select 1 from public.summit_demo_batches b join public.organizations o on o.id=b.org_id where b.org_id=j.org_id and o.is_test and b.removed_at is null and j.run_id=any(b.run_ids)) then null else case j.engine when '_scoring' then '_narrative' when '_narrative' then '_publish' end end;
      if v_next is not null then
        select coalesce(max(version), 0) into v_base from reports where run_id = j.run_id;
        insert into audit_job_runs (run_id, org_id, engine, kind, result)
          values (j.run_id, j.org_id, v_next, 'step', jsonb_build_object('base_version', v_base))
          on conflict (run_id, engine) do nothing returning id into v_id;
        if v_id is not null then perform public.audit_job_send(v_id, 0); end if;
      end if;
    end if;
    return p_status;
  end if;
  update audit_job_runs set error_code = left(coalesce(p_error, 'INTERNAL_ERROR'), 40), finished_at = now(),
         duration_ms = (extract(epoch from (now() - started_at)) * 1000)::int where id = p_row;
  -- A job stopped at the 5-minute limit is retried once; other failures up to twice.
  if j.attempts < (case when p_error = 'ENGINE_TIMEOUT' then 2 else 3 end) then
    if j.msg_id is not null then perform pgmq.delete('audit_jobs', j.msg_id); end if;
    perform public.audit_job_send(p_row, 30 * (2 ^ (j.attempts - 1))::int);
    if j.kind = 'engine' then perform public.audit_alert_engine_problem(j.run_id, j.engine, false); end if;
    return 'retry';
  end if;
  update audit_job_runs set status = 'failed' where id = p_row;
  if j.msg_id is not null then perform pgmq.archive('audit_jobs', j.msg_id); end if;
  insert into audit_log (org_id, action, entity, entity_id) values (j.org_id, 'audit_job_failed:' || j.engine, 'audit_runs', j.run_id);
  perform public.audit_close_failed_engine(p_row, p_error);
  return 'failed';
end $function$;

CREATE OR REPLACE FUNCTION public.audit_claim_jobs(p_limit integer DEFAULT 5)
 RETURNS TABLE(row_id uuid, run_id uuid, org_id uuid, engine text, kind text, attempts integer)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare m record; j audit_job_runs;
begin
  for m in select * from pgmq.read('audit_jobs', 360, least(greatest(p_limit, 1), 5)) loop
    select * into j from audit_job_runs where id = (m.message->>'row_id')::uuid for update;
    if j.id is null or j.msg_id is distinct from m.msg_id or j.status in ('done','failed','skipped') then
      perform pgmq.delete('audit_jobs', m.msg_id); continue;
    end if;
    if j.attempts >= 3 then
      update audit_job_runs set status = 'failed', error_code = 'ENGINE_TIMEOUT', finished_at = now() where id = j.id;
      perform pgmq.archive('audit_jobs', m.msg_id);
      insert into audit_log (org_id, action, entity, entity_id) values (j.org_id, 'audit_job_failed:' || j.engine, 'audit_runs', j.run_id);
      perform public.audit_close_failed_engine(j.id, 'ENGINE_TIMEOUT');
      continue;
    end if;
    update audit_job_runs set status = 'running', attempts = audit_job_runs.attempts + 1, started_at = now(),
           finished_at = null, duration_ms = null where id = j.id;
    row_id := j.id; run_id := j.run_id; org_id := j.org_id; engine := j.engine; kind := j.kind; attempts := j.attempts + 1;
    return next;
  end loop;
end $function$;

REVOKE ALL ON FUNCTION public.audit_alert_engine_problem(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.audit_close_failed_engine(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.audit_alert_engine_problem(uuid, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.audit_close_failed_engine(uuid, text) TO service_role;