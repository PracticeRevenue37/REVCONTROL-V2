-- Live-testing fixes: real MFA counts, Test badge data, eligibility appeals, one open exclusion match per person/record, unique report versions.
-- No audit engine SQL or dollar math is changed.

create or replace function public.admin_mfa_summary()
returns table (role app_role, mfa_enrolled boolean, last_sign_in_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.role, exists (select 1 from auth.mfa_factors m where m.user_id = p.id and m.status = 'verified'), u.last_sign_in_at
  from profiles p join auth.users u on u.id = p.id
  where public.is_admin()
$$;
revoke all on function public.admin_mfa_summary() from public, anon;
grant execute on function public.admin_mfa_summary() to authenticated, service_role;

drop function if exists public.admin_org_list(text, text);
create function public.admin_org_list(p_search text default null, p_status text default null)
returns table (id uuid, name text, specialty text, lead_status text, is_client boolean, created_at timestamptz, provider_count integer,
  headline_usd numeric, last_run_status text, coders text, sales_reps text, crm_lead_id text, utm_campaign text, is_test boolean)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.specialty, o.lead_status, coalesce(o.is_client, false), o.created_at, o.provider_count,
    (select (r.totals->>'headline_usd')::numeric from audit_runs r where r.org_id = o.id and r.tier = 1 and r.status = 'complete'
      order by r.finished_at desc nulls last limit 1),
    (select r.status::text from audit_runs r where r.org_id = o.id order by r.created_at desc limit 1),
    (select string_agg(p.full_name, ', ') from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id and a.assignment = 'coder'),
    (select string_agg(p.full_name, ', ') from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id and a.assignment = 'sales'),
    o.crm_lead_id, o.utm->>'utm_campaign', coalesce(o.is_test, false)
  from organizations o
  where not coalesce(o.is_internal, false) and public.internal_aal_ok()
    and public.current_app_role() in ('admin','sales','coder') and public.is_member(o.id)
    and (p_search is null or o.name ilike '%' || p_search || '%')
    and (p_status is null or o.lead_status = p_status)
  order by o.created_at desc
$$;
revoke all on function public.admin_org_list(text, text) from public, anon;
grant execute on function public.admin_org_list(text, text) to authenticated, service_role;

create or replace function public.admin_monitoring_review_queue()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('run_id', ar.id, 'org_id', ar.org_id, 'org', o.name, 'is_test', coalesce(o.is_test, false), 'month', ar.monitoring_month,
           'reason', rp.hold_reason, 'held_at', ar.monitoring_review_held_at,
           'business_days', (select count(*) from generate_series(ar.monitoring_review_held_at::date + 1, current_date, interval '1 day') d
                              where extract(isodow from d) < 6)) order by ar.monitoring_review_held_at), '[]')
    from audit_runs ar join organizations o on o.id = ar.org_id
    join lateral (select hold_reason from reports where run_id = ar.id order by version desc limit 1) rp on true
   where public.is_admin() and ar.monitoring_month is not null and ar.monitoring_review_held_at is not null
     and ar.monitoring_review_cleared_at is null
     and not exists (select 1 from reports r where r.run_id = ar.id and r.published_at is not null and r.unpublished_at is null)
$$;

create or replace function public.appeal_letter_category(p_denial_category text)
returns text language sql immutable set search_path = public as $$
  select case p_denial_category
    when 'medical_necessity' then 'medical_necessity'
    when 'coding_bundling' then 'bundling_modifier'
    when 'timely_filing' then 'timely_filing'
    when 'missing_info' then 'missing_info'
    when 'prior_auth' then 'authorization'
    else null end
$$;

create or replace function public.appeal_workbench(p_org uuid)
returns table(denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[], category text, amount numeric,
  expected numeric, estimate numeric, rate numeric, rate_basis integer, appeal_deadline date, days_left integer, claim_ref text, cpt text,
  has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date, recovered_amount numeric, attachments jsonb,
  updated_at timestamptz, standard_estimate numeric, default_rate numeric)
language plpgsql stable security definer set search_path = public as $$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return query
  with g as (select * from appeal_group_rates(p_org) r where r.closed >= v_min),
  base as (
    select d.id, a.id aid, a.status ast,
      case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end lc,
      coalesce(py.name, 'Unknown payer') pn,
      d.carc dc, d.rarc dr, coalesce(d.category, 'other') cat, coalesce(d.denied_amount, cl.charge) amt,
      line_expected_allowed(p_org, d.payer_id, cl.cpt, cl.units, cl.charge) ex, g.rate gr, g.closed gc, d.appeal_deadline dl,
      c.claim_number cn, cl.cpt cp, a.letter_text is not null hl, coalesce(a.letter_ai, false) la, a.sent_at, a.pending_at, a.closed_at,
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at
    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
          and (d.appeal_deadline is null or d.appeal_deadline >= current_date))))
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl and b.cat <> 'eligibility', b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at,
    case when b.cat = 'timely_filing' then null else round(b.ex * v_over, 2) end, v_over
  from base b order by b.dl nulls last, b.amt desc;
end $$;

create or replace function public.exclusion_match_key(p_org uuid, p_type text, p_subject uuid, p_source text, p_rec jsonb)
returns text language sql immutable set search_path = public as $$
  select concat_ws('|', p_org, p_type, p_subject, p_source, p_rec->>'npi', lower(p_rec->>'last_name'), lower(p_rec->>'first_name'), p_rec->>'excl_date')
$$;

create or replace function public.admin_exclusion_queue(p_all boolean default false)
returns jsonb language sql stable security definer set search_path = public as $$
  with c as (
    select c.*, public.exclusion_match_key(c.org_id, c.subject_type, c.subject_id, c.source, c.matched_record) k
    from exclusion_checks c where c.result <> 'clear'
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'org', o.name, 'org_id', c.org_id, 'is_test', coalesce(o.is_test, false), 'run_id', c.run_id,
    'subject_type', c.subject_type, 'subject_name', c.subject_name, 'subject_npi', c.subject_npi, 'source', c.source,
    'result', c.result, 'matched_record', c.matched_record, 'data_version', c.data_version, 'checked_at', c.checked_at,
    'review_decision', c.review_decision, 'review_note', c.review_note, 'reviewed_at', c.reviewed_at,
    'open_repeats', (select count(*) from c c2 where c2.k = c.k and c2.review_decision is null and c2.id <> c.id),
    'reviewer', (select full_name from profiles where id = c.reviewed_by)) order by c.checked_at), '[]')
  from c join organizations o on o.id = c.org_id
  where public.is_admin()
    and (p_all or (c.review_decision is null and not exists (
      select 1 from c e where e.k = c.k and e.review_decision is null and (e.checked_at, e.id) < (c.checked_at, c.id))))
$$;

create or replace function public.admin_review_exclusion(p_check uuid, p_decision text, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; v_key text; r record; v_runs uuid[] := '{}'; v_run uuid; v_released uuid[] := '{}';
begin
  perform public.require_admin();
  if p_decision not in ('confirmed','cleared') then raise exception 'Decision must be confirmed or cleared'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Please record how you verified this (e.g. NPI / DOB checked)'; end if;
  select * into c from exclusion_checks where id = p_check;
  if c is null then raise exception 'Check not found'; end if;
  v_key := public.exclusion_match_key(c.org_id, c.subject_type, c.subject_id, c.source, c.matched_record);
  for r in
    update exclusion_checks x set review_decision = p_decision, review_note = trim(p_note), reviewed_by = auth.uid(), reviewed_at = now(),
           result = case when p_decision = 'confirmed' then 'confirmed_match' else x.result end
     where x.result <> 'clear' and (x.id = p_check or (x.review_decision is null
           and public.exclusion_match_key(x.org_id, x.subject_type, x.subject_id, x.source, x.matched_record) = v_key))
    returning x.id, x.run_id, x.org_id
  loop
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), r.org_id, 'exclusion_' || p_decision, 'exclusion_checks', r.id);
    if not r.run_id = any(v_runs) then v_runs := v_runs || r.run_id; end if;
  end loop;
  foreach v_run in array v_runs loop
    perform public.sync_exclusion_findings(v_run);
    if v_run <> c.run_id and public.run_hold_reason(v_run) is null then v_released := v_released || v_run; end if;
  end loop;
  return jsonb_build_object('run_id', c.run_id, 'still_held', public.run_hold_reason(c.run_id) is not null, 'released_runs', to_jsonb(v_released));
end $$;

update reports r set version = s.n
  from (select id, row_number() over (partition by run_id order by version, coalesce(published_at, unpublished_at) nulls last, id)::int n from reports) s
 where s.id = r.id and r.version is distinct from s.n;

create or replace function public.reports_assign_version() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('reports_version:' || new.run_id::text, 0));
  select coalesce(max(version), 0) + 1 into new.version from reports where run_id = new.run_id;
  return new;
end $$;
revoke all on function public.reports_assign_version() from public, anon, authenticated;
drop trigger if exists reports_assign_version on public.reports;
create trigger reports_assign_version before insert on public.reports for each row execute function public.reports_assign_version();
create unique index if not exists reports_run_version_unique on public.reports (run_id, version);
