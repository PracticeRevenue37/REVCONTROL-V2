-- Monthly audits: review by exception. A monthly (monitoring) run is held for staff review when it raised a high alert,
-- its data quality score is below 90, or an exclusion match waits (as for every audit). Otherwise it publishes as before.
-- Normal (non-monthly) audits keep the existing exclusion-only rule. Engine SQL and audit math are unchanged.

alter table public.audit_runs add column if not exists monitoring_review_held_at timestamptz;
alter table public.audit_runs add column if not exists monitoring_review_cleared_at timestamptz;
alter table public.audit_runs add column if not exists monitoring_review_cleared_by uuid;
alter table public.audit_runs add column if not exists monitoring_review_reminded_at timestamptz;

create or replace function public.monitoring_metric_label(p_metric text) returns text
language sql immutable as $$
  select case p_metric when 'denial_rate' then 'Denial rate' when 'days_in_ar' then 'Days in A/R'
    when 'net_collection_rate' then 'Net collection rate' when 'underpayment_usd' then 'Underpayments' else p_metric end
$$;

create or replace function public.monitoring_review_reason(p_run uuid) returns text
language plpgsql security definer set search_path = public as $$
declare run record; v_parts text[] := '{}'; v_score int; a record;
begin
  select id, org_id, monitoring_month, data_quality, monitoring_review_cleared_at into run from audit_runs where id = p_run;
  if run.id is null or run.monitoring_month is null or run.monitoring_review_cleared_at is not null then return null; end if;
  perform public.monitoring_compute_metrics(run.org_id, run.monitoring_month);
  perform public.monitoring_detect(run.org_id, run.monitoring_month);
  for a in select metric, payer_name from monitoring_alerts
            where org_id = run.org_id and month = run.monitoring_month and severity = 'high' order by metric, payer_name nulls first loop
    v_parts := v_parts || ('High alert: ' || public.monitoring_metric_label(a.metric) || coalesce(' · ' || a.payer_name, ''));
  end loop;
  v_score := nullif(run.data_quality->>'score', '')::int;
  if v_score is not null and v_score < 90 then v_parts := v_parts || ('Data quality ' || v_score || '/100'); end if;
  return nullif(array_to_string(v_parts, '; '), '');
end $$;
revoke execute on function public.monitoring_review_reason(uuid) from public, anon, authenticated;

create or replace function public.run_hold_reason(p_run uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_excl text; v_mon text;
begin
  select case when exists (select 1 from exclusion_checks where run_id = p_run and result in ('possible_match','confirmed_match')
                           and review_decision is null)
              then 'Exclusion list match waiting for admin review' end into v_excl;
  if exists (select 1 from audit_runs where id = p_run and monitoring_month is not null) then
    v_mon := public.monitoring_review_reason(p_run);
  end if;
  return nullif(concat_ws('; ', v_excl, v_mon), '');
end $$;

create or replace function public.monitoring_on_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_month date; v_admin text;
begin
  select monitoring_month into v_month from audit_runs where id = new.run_id;
  if v_month is null then return new; end if;
  if tg_op = 'INSERT' then
    perform public.monitoring_compute_metrics(new.org_id, v_month);
    perform public.monitoring_detect(new.org_id, v_month);
    if new.published_at is null and new.hold_reason is not null then
      update audit_runs set monitoring_review_held_at = coalesce(monitoring_review_held_at, now()) where id = new.run_id;
      for v_admin in select a from public.admin_emails() a loop
        perform public.queue_email(new.org_id, 'admin_monitoring_review', '{}',
                                   'monreview:' || new.run_id || ':' || v_admin, v_admin);
      end loop;
    end if;
  end if;
  if new.published_at is not null and new.unpublished_at is null
     and (tg_op = 'INSERT' or old.published_at is null) then
    perform public.queue_email(new.org_id, 'monitoring_summary', jsonb_build_object('path', '/app/trends'),
                               'monitoring:' || new.org_id || ':' || v_month);
  end if;
  return new;
end $$;

create or replace function public.admin_monitoring_review_queue() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('run_id', ar.id, 'org_id', ar.org_id, 'org', o.name, 'month', ar.monitoring_month,
           'reason', rp.hold_reason, 'held_at', ar.monitoring_review_held_at,
           'business_days', (select count(*) from generate_series(ar.monitoring_review_held_at::date + 1, current_date, interval '1 day') d
                              where extract(isodow from d) < 6)) order by ar.monitoring_review_held_at), '[]')
    from audit_runs ar join organizations o on o.id = ar.org_id
    join lateral (select hold_reason from reports where run_id = ar.id order by version desc limit 1) rp on true
   where public.is_admin() and ar.monitoring_month is not null and ar.monitoring_review_held_at is not null
     and ar.monitoring_review_cleared_at is null
     and not exists (select 1 from reports r where r.run_id = ar.id and r.published_at is not null and r.unpublished_at is null)
$$;
revoke execute on function public.admin_monitoring_review_queue() from public, anon;
grant execute on function public.admin_monitoring_review_queue() to authenticated;

create or replace function public.admin_release_monitoring_review(p_run uuid, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  perform public.require_admin();
  if coalesce(trim(p_note), '') = '' then raise exception 'Please note what you checked before publishing' using errcode = '22023'; end if;
  update audit_runs set monitoring_review_cleared_at = now(), monitoring_review_cleared_by = auth.uid()
   where id = p_run and monitoring_month is not null and monitoring_review_cleared_at is null returning org_id into v_org;
  if v_org is null then raise exception 'Not waiting for review' using errcode = '22023'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), v_org, 'monitoring_review_release', 'audit_runs', p_run);
  return jsonb_build_object('run_id', p_run, 'still_held', public.run_hold_reason(p_run) is not null);
end $$;
revoke execute on function public.admin_release_monitoring_review(uuid, text) from public, anon;
grant execute on function public.admin_release_monitoring_review(uuid, text) to authenticated;

create or replace function public.monitoring_review_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_admin text; n int := 0;
begin
  for r in select ar.id, ar.org_id from audit_runs ar
            where ar.monitoring_month is not null and ar.monitoring_review_held_at is not null
              and ar.monitoring_review_cleared_at is null and ar.monitoring_review_reminded_at is null
              and not exists (select 1 from reports p where p.run_id = ar.id and p.published_at is not null and p.unpublished_at is null)
              and (select count(*) from generate_series(ar.monitoring_review_held_at::date + 1, current_date, interval '1 day') d
                    where extract(isodow from d) < 6) > 2 loop
    for v_admin in select a from public.admin_emails() a loop
      perform public.queue_email(r.org_id, 'admin_monitoring_review', '{"reminder": true}',
                                 'monreview-remind:' || r.id || ':' || v_admin, v_admin);
    end loop;
    update audit_runs set monitoring_review_reminded_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.monitoring_review_reminders() from public, anon, authenticated;
grant execute on function public.monitoring_review_reminders() to service_role;

select cron.schedule('monitoring-review-reminders', '0 13 * * 1-5', $cron$ select public.monitoring_review_reminders() $cron$);

drop policy if exists "Metrics readable by practice and assigned staff" on public.monthly_metrics;
create policy "Metrics readable by staff now, practice after publish" on public.monthly_metrics
  for select to authenticated using (
    (public.can_manage_actions(org_id) and not public.is_practice_user(org_id))
    or (public.is_practice_user(org_id) and public.monitoring_month_published(org_id, month)));