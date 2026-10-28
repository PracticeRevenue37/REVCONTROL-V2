-- lovable-cron-fallback-reviewed: user-required one-minute backstop; start-audit also wakes the worker immediately and the job only calls out when work is waiting
-- 0030 Audit job queue (PRD 15 "Queue and job rules", PRD 18.1)
-- Audits run as queued jobs: one prepare job (registry lookups), one job per engine,
-- then scoring -> narrative -> publish. Engine SQL (run_engine / engine_*) is unchanged;
-- the worker calls run_engine exactly as before.
create extension if not exists pgmq;
select pgmq.create('audit_jobs');

create table public.audit_job_runs (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.audit_runs(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  engine text not null,
  kind text not null default 'engine' check (kind in ('prepare','engine','step')),
  status text not null default 'queued' check (status in ('queued','running','done','failed','skipped')),
  attempts integer not null default 0,
  msg_id bigint,
  next_attempt_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  duration_ms integer,
  error_code text,
  result jsonb,
  created_at timestamptz not null default now(),
  unique (run_id, engine)
);
create index audit_job_runs_open_idx on public.audit_job_runs (status) where status in ('queued','running');
create index audit_job_runs_org_idx on public.audit_job_runs (org_id);

grant select on public.audit_job_runs to authenticated;
grant all on public.audit_job_runs to service_role;
alter table public.audit_job_runs enable row level security;
-- practice_owner / practice_member: own organization. coder / sales: assigned organizations
-- (is_member covers profile org + org_assignments). admin: everything.
create policy "Members read own audit jobs" on public.audit_job_runs for select to authenticated
  using (public.is_member(org_id));
create policy "Admins read all audit jobs" on public.audit_job_runs for select to authenticated
  using (public.is_admin());
-- No insert/update/delete policies: only the server worker (service role) writes.

-- Send (or re-send) one job row to the queue. A row only accepts its newest message.
create or replace function public.audit_job_send(p_row uuid, p_delay integer default 0) returns void
language plpgsql security definer set search_path = public as $$
declare v_msg bigint;
begin
  select * into v_msg from pgmq.send('audit_jobs', jsonb_build_object('row_id', p_row), greatest(p_delay, 0));
  update audit_job_runs set msg_id = v_msg, status = 'queued',
         next_attempt_at = now() + make_interval(secs => greatest(p_delay, 0))
   where id = p_row;
end $$;

-- When every engine job is finished and none failed, queue scoring exactly once.
create or replace function public.audit_try_finalize(p_run uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_id uuid;
begin
  if not exists (select 1 from audit_job_runs where run_id = p_run and kind = 'engine') then return false; end if;
  if exists (select 1 from audit_job_runs where run_id = p_run and kind = 'engine' and status not in ('done','skipped')) then return false; end if;
  select org_id into v_org from audit_runs where id = p_run;
  insert into audit_job_runs (run_id, org_id, engine, kind) values (p_run, v_org, '_scoring', 'step')
    on conflict (run_id, engine) do nothing returning id into v_id;
  if v_id is not null then perform public.audit_job_send(v_id, 0); return true; end if;
  return false;
end $$;

-- Create/refresh the jobs of a run. Safe to call repeatedly (start, restart, admin re-run, resume).
create or replace function public.enqueue_audit_run(p_run uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_prep text; r record; n integer := 0; v_reset boolean := false;
begin
  select org_id into v_org from audit_runs where id = p_run;
  if v_org is null then raise exception 'Run not found'; end if;
  insert into audit_job_runs (run_id, org_id, engine, kind) values (p_run, v_org, '_prepare', 'prepare')
    on conflict (run_id, engine) do nothing;
  select status into v_prep from audit_job_runs where run_id = p_run and engine = '_prepare';
  if v_prep = 'done' then
    insert into audit_job_runs (run_id, org_id, engine, kind)
      select p_run, v_org, e.engine, 'engine' from engine_jobs e where e.run_id = p_run
      on conflict (run_id, engine) do nothing;
    -- Admin re-run: engine_jobs put back to queued while the job row already finished.
    update audit_job_runs j set status = 'queued', attempts = 0, error_code = null, msg_id = null,
           started_at = null, finished_at = null, duration_ms = null
      from engine_jobs e
     where j.run_id = p_run and j.kind = 'engine' and e.run_id = p_run and e.engine = j.engine
       and e.status = 'queued' and j.status in ('done','failed','skipped');
    if found then v_reset := true; end if;
    -- A re-run must score and publish again.
    if v_reset then delete from audit_job_runs where run_id = p_run and kind = 'step'; end if;
  elsif v_prep = 'failed' then
    update audit_job_runs set status = 'queued', attempts = 0, error_code = null, msg_id = null
     where run_id = p_run and engine = '_prepare';
  end if;
  for r in select id from audit_job_runs where run_id = p_run and (
        (status = 'queued' and (msg_id is null or coalesce(next_attempt_at, created_at) < now() - interval '10 minutes'))
     or (status = 'running' and started_at < now() - interval '6 minutes')) loop
    perform public.audit_job_send(r.id, 0); n := n + 1;
  end loop;
  update audit_runs set status = 'running', started_at = coalesce(started_at, now())
   where id = p_run and status in ('queued','failed');
  perform public.audit_try_finalize(p_run);
  return n;
end $$;

-- Take up to p_limit ready jobs. A message seen again after its 6-minute visibility window
-- means the previous worker died mid-job: that counts as an attempt and the job is retried.
create or replace function public.audit_claim_jobs(p_limit integer default 5)
returns table (row_id uuid, run_id uuid, org_id uuid, engine text, kind text, attempts integer)
language plpgsql security definer set search_path = public as $$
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
      continue;
    end if;
    update audit_job_runs set status = 'running', attempts = audit_job_runs.attempts + 1, started_at = now(),
           finished_at = null, duration_ms = null where id = j.id;
    row_id := j.id; run_id := j.run_id; org_id := j.org_id; engine := j.engine; kind := j.kind; attempts := j.attempts + 1;
    return next;
  end loop;
end $$;

-- Record a finished attempt and queue whatever comes next. p_status: done | skipped | failed.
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
  if j.attempts < 3 then
    -- retry with backoff: 30 s, then 60 s
    if j.msg_id is not null then perform pgmq.delete('audit_jobs', j.msg_id); end if;
    perform public.audit_job_send(p_row, 30 * (2 ^ (j.attempts - 1))::int);
    return 'retry';
  end if;
  update audit_job_runs set status = 'failed' where id = p_row;
  if j.msg_id is not null then perform pgmq.archive('audit_jobs', j.msg_id); end if;
  insert into audit_log (org_id, action, entity, entity_id) values (j.org_id, 'audit_job_failed:' || j.engine, 'audit_runs', j.run_id);
  return 'failed';
end $$;

-- Wake the worker over HTTP only when a job is ready (used by start-audit and worker chaining).
create or replace function public.audit_wake_worker() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from pgmq.q_audit_jobs where vt <= now()) then
    perform public.call_app_job('audit-worker'); return true;
  end if;
  return false;
end $$;

do $$ declare f text; begin
  foreach f in array array['audit_job_send(uuid,integer)','enqueue_audit_run(uuid)','audit_try_finalize(uuid)',
    'audit_claim_jobs(integer)','audit_job_finish(uuid,text,text,jsonb)','audit_wake_worker()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Every minute: wake the worker only when audit work is waiting (backstop for the immediate call).
select cron.schedule('audit-worker', '* * * * *', $cron$ select public.audit_wake_worker() $cron$);
