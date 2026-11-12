-- Plan rules: Free report summary (server-side), five usage limits, one free audit per 12 months, re-audit allowance,
-- inactive users after downgrade. Audit engines, findings and dollar math are not changed.

create or replace function public.org_plan(p_org uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select case when plan = 'monitoring' then 'complete' else plan end from organizations where id = p_org), 'free')
$$;
create or replace function public.plan_label(p text) returns text language sql immutable as $$
  select case p when 'essentials' then 'Essentials' when 'complete' then 'Complete' else 'Free Audit' end
$$;
-- Absent key = not included (0); JSON null = unlimited.
create or replace function public.plan_limit(p_org uuid, p_key text) returns integer language sql stable security definer set search_path = public as $$
  select case when s.limits ? p_key then (s.limits->>p_key)::integer else 0 end from plan_settings s where s.plan = public.org_plan(p_org)
$$;
revoke all on function public.org_plan(uuid) from public, anon;
revoke all on function public.plan_limit(uuid, text) from public, anon;
grant execute on function public.org_plan(uuid) to authenticated, service_role;
grant execute on function public.plan_limit(uuid, text) to authenticated, service_role;

-- Free report: summary copy only. Kill switch: feature flag free_report_trim (off until the matching site code is published).
insert into public.feature_flags (flag, enabled, rollout_percent) values ('free_report_trim', false, 0) on conflict (flag) do nothing;

create or replace function public.report_locked_for_caller(p_org uuid) returns boolean language sql stable security definer set search_path = public as $$
  select case when public.is_practice_user(p_org) and public.org_plan(p_org) = 'free' then public.feature_enabled('free_report_trim', p_org) else false end
$$;
grant execute on function public.report_locked_for_caller(uuid) to authenticated;

-- Totals by area, KPIs, data quality, compliance screening in full; top 3 non-compliance findings in full (payload order is
-- priority order); every compliance finding in full; all other findings title + dollar amount only. Detail sections emptied.
create or replace function public.report_free_view(p jsonb) returns jsonb language sql immutable as $$
  with f as (select t.v, t.o, (t.v->>'direction' = 'compliance' or t.v->>'engine' = 'exclusion') is_comp
             from jsonb_array_elements(coalesce(p->'findings', '[]'::jsonb)) with ordinality t(v, o)),
  r as (select v, o, is_comp, row_number() over (partition by is_comp order by o) rn from f),
  x as (select o, case when is_comp or rn <= 3 then v
                  else jsonb_build_object('id', v->'id', 'title', v->'title', 'dollar_impact', v->'dollar_impact', 'engine', v->'engine',
                                          'direction', v->'direction', 'category', v->'category', 'locked', true) end v from r)
  select jsonb_build_object(
    'plan_locked', true, 'meta', p->'meta', 'headline', p->'headline', 'kpis', coalesce(p->'kpis', '[]'::jsonb),
    'data_quality', p->'data_quality', 'compliance', p->'compliance', 'checks', coalesce(p->'checks', '[]'::jsonb), 'disclaimer', p->'disclaimer',
    'findings', coalesce((select jsonb_agg(v order by o) from x), '[]'::jsonb),
    'action_plan', '[]'::jsonb, 'scorecards', '[]'::jsonb,
    'revenue_cycle', jsonb_build_object('status', 'locked', 'ar_as_of', null, 'total_ar', null, 'ar_buckets', '[]'::jsonb, 'ar_by_payer', '[]'::jsonb, 'collections_trend', '[]'::jsonb),
    'denials', jsonb_build_object('status', 'locked', 'by_payer', '[]'::jsonb, 'top_reasons', '[]'::jsonb, 'trend', '[]'::jsonb, 'preventable_share_pct', null, 'recoverable_usd', null, 'timely_filing_lines', null),
    'underpayments', jsonb_build_object('lines', null, 'period_usd', null, 'annualized_usd', null, 'by_payer', '[]'::jsonb, 'by_cpt', '[]'::jsonb, 'payers_without_contract', '[]'::jsonb, 'note', null),
    'coding', jsonb_build_object('em', '[]'::jsonb, 'mod25', '[]'::jsonb, 'mod25_practice_pct', null, 'mod25_threshold_pct', null, 'mod59', '[]'::jsonb, 'global_period_lines', null, 'note', null),
    'bundling', jsonb_build_object('status', 'locked', 'ptp_pairs_without_modifier', null, 'bundling_avoidable_usd', null, 'mue_encounters', null, 'findings', '[]'::jsonb),
    'workflow', jsonb_build_object('skipped', 'locked'))
$$;
grant execute on function public.report_free_view(jsonb) to authenticated;

create policy reports_free_plan_summary_only on public.reports as restrictive for select to authenticated
  using (not public.report_locked_for_caller(org_id));
create policy findings_free_plan_summary_only on public.findings as restrictive for select to authenticated
  using (not public.report_locked_for_caller(org_id));

-- Latest published version for the caller (trimmed for Free practices).
create or replace function public.report_for_viewer(p_run uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o uuid; r reports;
begin
  select org_id into o from audit_runs where id = p_run;
  if o is null or not (public.security_session_valid() and public.can_see_phi(o)) then raise exception 'Forbidden' using errcode = '42501'; end if;
  select * into r from reports where run_id = p_run and org_id = o and published_at is not null and unpublished_at is null order by version desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('id', r.id, 'version', r.version, 'template', to_jsonb(r)->>'template', 'change_note', r.change_note,
    'findings_updated', r.findings_updated, 'published_at', r.published_at, 'unpublished_at', r.unpublished_at,
    'payload', case when public.report_locked_for_caller(o) then public.report_free_view(r.payload) else r.payload end);
end $$;
revoke all on function public.report_for_viewer(uuid) from public, anon;
grant execute on function public.report_for_viewer(uuid) to authenticated;

-- Opportunity totals while an audit runs (engine, direction, dollars only) so the status page no longer reads findings rows.
create or replace function public.run_opportunity_totals(p_run uuid) returns table (engine text, direction text, dollar_impact numeric)
language plpgsql stable security definer set search_path = public as $$
declare o uuid;
begin
  select org_id into o from audit_runs where id = p_run;
  if o is null or not (public.security_session_valid() and public.can_see_phi(o)) then raise exception 'Forbidden' using errcode = '42501'; end if;
  return query select f.engine, f.direction::text, sum(f.dollar_impact) from findings f
    where f.run_id = p_run and not (public.is_practice_user(o) and f.engine = 'exclusion' and f.category = 'pending_review')
    group by 1, 2;
end $$;
revoke all on function public.run_opportunity_totals(uuid) from public, anon;
grant execute on function public.run_opportunity_totals(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.report_version_history(p_run uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE o uuid; result jsonb; lk boolean; BEGIN SELECT org_id INTO o FROM audit_runs WHERE id=p_run; IF o IS NULL OR NOT(public.security_session_valid() AND public.can_see_phi(o) AND public.feature_enabled('report_history',o)) THEN RAISE EXCEPTION 'Forbidden' USING errcode='42501'; END IF; IF public.run_hold_reason(p_run) IS NOT NULL THEN RETURN '[]'::jsonb; END IF; lk := public.report_locked_for_caller(o); SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'version',r.version,'change_note',r.change_note,'findings_updated',r.findings_updated,'published_at',r.published_at,'payload',CASE WHEN lk THEN public.report_free_view(r.payload) ELSE r.payload END,'template',to_jsonb(r)->>'template') ORDER BY version DESC),'[]'::jsonb) INTO result FROM reports r WHERE r.run_id=p_run AND r.org_id=o AND r.published_at IS NOT NULL AND r.hold_reason IS NULL AND (r.unpublished_at IS NULL OR r.superseded_at IS NOT NULL); INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(auth.uid(),o,'view_report_history','audit_runs',p_run); RETURN result; END $$;

-- Claim-level appendix/exports, Tier 2 and 90-day re-audit join the plan grid (database gate via plan_pre_request).
insert into public.plan_features (feature_key, label, path_regex, in_essentials, in_complete) values
 ('report_details', 'Claim-level appendix and exports', '^/(rpc/)?report_appeal_list$', true, true),
 ('reaudit', '90-day re-audit', '^/(rpc/)?start_reaudit$', true, true),
 ('tier2', 'Tier 2 chart review', '^/(rpc/)?request_tier2$', false, true)
on conflict (feature_key) do nothing;

-- Usage limits (appeal letters/month, scrubber claims/month, Tier 2 charts/quarter). Statement-level so a batch counts once.
create or replace function public.plan_usage_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare o uuid; lim int; used int; k text := tg_argv[0]; pl text; what text;
begin
  for o in select distinct n.org_id from new_rows n loop
    lim := public.plan_limit(o, k);
    continue when lim is null;
    pl := public.plan_label(public.org_plan(o));
    if k = 'appeal_letters_month' then
      select count(*) into used from appeals where org_id = o and created_at >= date_trunc('month', now());
      what := format('%s appeal letters a month', lim);
    elsif k = 'scrub_claims_month' then
      select count(*) into used from scrub_claims c join scrub_batches b on b.id = c.batch_id where c.org_id = o and b.created_at >= date_trunc('month', now());
      what := format('%s scrubber claims a month', lim);
    else
      select count(*) into used from sample_encounters e join audit_runs r on r.id = e.run_id where e.org_id = o and r.created_at >= date_trunc('quarter', now());
      what := format('%s Tier 2 charts a quarter', lim);
    end if;
    if used > lim then
      raise exception '%', format('PLAN_LIMIT: Your %s plan includes %s, and this period''s are used. Talk to us to raise the limit.', pl, what) using errcode = 'P0403';
    end if;
  end loop;
  return null;
end $$;
revoke all on function public.plan_usage_guard() from public, anon, authenticated;
create trigger appeals_plan_limit after insert on public.appeals referencing new table as new_rows
  for each statement execute function public.plan_usage_guard('appeal_letters_month');
create trigger scrub_claims_plan_limit after insert on public.scrub_claims referencing new table as new_rows
  for each statement execute function public.plan_usage_guard('scrub_claims_month');
create trigger sample_encounters_plan_limit after insert on public.sample_encounters referencing new table as new_rows
  for each statement execute function public.plan_usage_guard('tier2_charts_quarter');

-- One free audit per 12 months (re-audits never count); re-audit allowance: Free none, Essentials 1 per 90 days,
-- Complete 1 extra per calendar quarter. Test/internal practices and admins are exempt.
create or replace function public.audit_runs_plan_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare pl text; nxt timestamptz;
begin
  if exists (select 1 from organizations where id = new.org_id and (coalesce(is_test, false) or coalesce(is_internal, false)))
     or coalesce(public.current_app_role()::text, '') = 'admin' then return new; end if;
  pl := public.org_plan(new.org_id);
  if new.baseline_run_id is not null then
    if pl = 'free' then
      raise exception 'PLAN_LIMIT: The 90-day re-audit is part of Essentials and Complete. Talk to us to upgrade.' using errcode = 'P0403';
    elsif pl = 'essentials' then
      select max(created_at) + interval '90 days' into nxt from audit_runs where org_id = new.org_id and baseline_run_id is not null and status <> 'failed';
      if nxt > now() then
        raise exception '%', format('PLAN_LIMIT: Essentials includes one 90-day re-audit every 90 days. Your next one is available from %s.', to_char(nxt, 'Mon DD, YYYY')) using errcode = 'P0403';
      end if;
    elsif exists (select 1 from audit_runs where org_id = new.org_id and baseline_run_id is not null and status <> 'failed' and created_at >= date_trunc('quarter', now())) then
      raise exception 'PLAN_LIMIT: Complete includes one extra re-audit each quarter, and this quarter''s is used.' using errcode = 'P0403';
    end if;
  elsif new.tier = 1 and new.monitoring_month is null and new.source_run_id is null and pl = 'free' then
    select max(created_at) + interval '12 months' into nxt from audit_runs
      where org_id = new.org_id and tier = 1 and baseline_run_id is null and monitoring_month is null and status <> 'failed';
    if nxt > now() then
      raise exception '%', format('PLAN_LIMIT: The Free Audit includes one audit every 12 months. Your next free audit is available from %s. Talk to us about Essentials or Complete.', to_char(nxt, 'Mon DD, YYYY')) using errcode = 'P0403';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.audit_runs_plan_guard() from public, anon, authenticated;
create trigger audit_runs_plan_guard before insert on public.audit_runs for each row execute function public.audit_runs_plan_guard();

-- Users per plan. Nobody is deleted on downgrade: the owner makes users inactive (sign-in blocked, data kept).
alter table public.profiles add column if not exists deactivated_at timestamptz;
comment on column public.profiles.deactivated_at is 'Set by the manage-users service when an owner/admin makes a practice user inactive (seat limit); sign-in is blocked, data kept.';

create or replace function public.org_active_seats(p_org uuid, p_except uuid default null) returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from profiles where org_id = p_org and role in ('practice_owner', 'practice_member') and deactivated_at is null and id is distinct from p_except
$$;
revoke all on function public.org_active_seats(uuid, uuid) from public, anon, authenticated;
grant execute on function public.org_active_seats(uuid, uuid) to service_role;

create or replace function public.org_seat_status(p_org uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.role() = 'service_role' or public.is_member(p_org) then jsonb_build_object(
    'plan', public.org_plan(p_org), 'limit', public.plan_limit(p_org, 'users'), 'active', public.org_active_seats(p_org),
    'pending', (select count(*) from invitations where org_id = p_org and accepted_at is null and expires_at > now()),
    'exempt', (select coalesce(is_test, false) or coalesce(is_internal, false) from organizations where id = p_org)) end
$$;
revoke all on function public.org_seat_status(uuid) from public, anon;
grant execute on function public.org_seat_status(uuid) to authenticated, service_role;

create or replace function public.list_team_inactive() returns setof uuid language sql stable security definer set search_path = public as $$
  select id from profiles where org_id = public.my_org_id() and public.is_practice_user(org_id) and deactivated_at is not null
$$;
revoke all on function public.list_team_inactive() from public, anon;
grant execute on function public.list_team_inactive() to authenticated;

-- Not security definer: current_user must be the real caller.
create or replace function public.profiles_seat_guard() returns trigger language plpgsql set search_path = public as $$
declare lim int;
begin
  if tg_op = 'UPDATE' and new.deactivated_at is distinct from old.deactivated_at and current_user not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if new.role in ('practice_owner', 'practice_member') and new.deactivated_at is null and new.org_id is not null
     and (tg_op = 'INSERT' or old.org_id is distinct from new.org_id or old.deactivated_at is not null or old.role not in ('practice_owner', 'practice_member'))
     and not coalesce((select coalesce(is_test, false) or coalesce(is_internal, false) from organizations where id = new.org_id), true) then
    lim := public.plan_limit(new.org_id, 'users');
    if lim is not null and public.org_active_seats(new.org_id, new.id) >= lim then
      raise exception '%', format('PLAN_LIMIT: Your %s plan includes %s users. Make a user inactive or talk to us to add more.', public.plan_label(public.org_plan(new.org_id)), lim) using errcode = 'P0403';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_seat_guard before insert or update on public.profiles for each row execute function public.profiles_seat_guard();

-- Audit Guide daily limit for a user (service role only); null = unlimited (staff).
create or replace function public.assistant_daily_limit(p_user uuid) returns integer language sql stable security definer set search_path = public as $$
  select case when p.role in ('admin', 'coder', 'sales') then null else public.plan_limit(p.org_id, 'chat_per_day') end from profiles p where p.id = p_user
$$;
revoke all on function public.assistant_daily_limit(uuid) from public, anon, authenticated;
grant execute on function public.assistant_daily_limit(uuid) to service_role;
