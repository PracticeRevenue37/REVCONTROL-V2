-- 0036 Audit queue timeouts (PRD 15 "Queue and job rules"). (0035 was recorded empty by mistake; this is the real change.)
-- Adds query cancellation for jobs that pass the 5-minute limit; engine SQL and results are unchanged.
-- The every-minute scheduler is unchanged: audit_wake_worker still makes its HTTP call only when a job waits.

create or replace function public.run_engine_job(p_run uuid, p_engine text, p_row uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('application_name', 'revlens_job:' || p_row::text, true);
  perform public.run_engine(p_run, p_engine);
end $$;

create or replace function public.audit_cancel_job(p_row uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record;
begin
  for r in select pid from pg_stat_activity where application_name = 'revlens_job:' || p_row::text and state = 'active' loop
    if pg_cancel_backend(r.pid) then n := n + 1; end if;
  end loop;
  return n;
end $$;

create or replace function public.audit_cancel_overdue() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record;
begin
  if not exists (select 1 from audit_job_runs where status = 'running') then return 0; end if;
  for r in select pid from pg_stat_activity where application_name like 'revlens\_job:%' and state = 'active'
             and query_start < now() - interval '5 minutes' loop
    if pg_cancel_backend(r.pid) then n := n + 1; end if;
  end loop;
  for r in select id, run_id, engine, kind from audit_job_runs where status = 'running' and started_at < now() - interval '6 minutes' loop
    if r.kind = 'engine' then
      update engine_jobs set status = 'failed', error_code = 'ENGINE_TIMEOUT', error = 'Stopped after 5 minutes', finished_at = now()
       where run_id = r.run_id and engine = r.engine and status = 'running';
    end if;
    perform public.audit_job_finish(r.id, 'failed', 'ENGINE_TIMEOUT', null);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.audit_job_finish(p_row uuid, p_status text, p_error text default null, p_result jsonb default null)
returns text
language plpgsql security definer set search_path = public as $$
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
      v_next := case j.engine when '_scoring' then '_narrative' when '_narrative' then '_publish' end;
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
    return 'retry';
  end if;
  update audit_job_runs set status = 'failed' where id = p_row;
  if j.msg_id is not null then perform pgmq.archive('audit_jobs', j.msg_id); end if;
  insert into audit_log (org_id, action, entity, entity_id) values (j.org_id, 'audit_job_failed:' || j.engine, 'audit_runs', j.run_id);
  return 'failed';
end $$;

create or replace function public.audit_wake_worker() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public.audit_cancel_overdue();
  if exists (select 1 from pgmq.q_audit_jobs where vt <= now()) then
    perform public.call_app_job('audit-worker'); return true;
  end if;
  return false;
end $$;

create or replace function public.admin_audit_queue() returns table (
  id uuid, run_id uuid, practice text, engine text, status text, attempts integer,
  queued_at timestamptz, started_at timestamptz, next_attempt_at timestamptz, age_seconds integer, error_code text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select j.id, j.run_id, o.name::text, j.engine, j.status, j.attempts, j.created_at, j.started_at, j.next_attempt_at,
           (extract(epoch from now() - coalesce(case when j.status = 'running' then j.started_at end, j.created_at)))::int,
           j.error_code
      from audit_job_runs j join organizations o on o.id = j.org_id
     where j.status in ('queued', 'running')
     order by j.created_at
     limit 200;
end $$;

do $$ declare f text; begin
  foreach f in array array['run_engine_job(uuid,text,uuid)','audit_cancel_job(uuid)','audit_cancel_overdue()',
    'audit_job_finish(uuid,text,text,jsonb)','audit_wake_worker()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
revoke all on function public.admin_audit_queue() from public, anon;
grant execute on function public.admin_audit_queue() to authenticated, service_role;
