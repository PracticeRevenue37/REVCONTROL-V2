create or replace function public.qa_decide(p_finding uuid, p_decision text, p_edited jsonb default null, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  f record; v_needs_second boolean; v_first record; v_status text; v_usd numeric; c record; e record; v_var text;
begin
  select * into f from findings where id = p_finding;
  if f is null or f.engine <> 'chart_review' then raise exception 'Finding not found'; end if;
  perform public.require_reviewer(f.org_id);
  if p_decision not in ('accept','edit','reject') then raise exception 'Decision must be accept, edit or reject'; end if;
  if p_decision in ('edit','reject') and coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required for Edit and Reject'; end if;
  if f.status <> 'open' then raise exception 'This finding already has a final decision'; end if;
  v_needs_second := (f.direction = 'overcode' and f.dollar_impact > get_setting('tier2.second_review_usd', 500))
                    or f.evidence->>'variance' = 'unsupported';
  select * into v_first from qa_reviews where finding_id = p_finding and not is_second_review order by decided_at limit 1;
  if v_needs_second and v_first.id is not null then
    if v_first.coder_id = auth.uid() and not public.is_admin() then
      raise exception 'A second coder (or an admin) must sign off on this finding';
    end if;
    insert into qa_reviews (finding_id, org_id, coder_id, decision, edited_values, reason, is_second_review)
    values (p_finding, f.org_id, auth.uid(), p_decision, p_edited, nullif(trim(p_reason), ''), true);
  else
    insert into qa_reviews (finding_id, org_id, coder_id, decision, edited_values, reason, is_second_review)
    values (p_finding, f.org_id, auth.uid(), p_decision, p_edited, nullif(trim(p_reason), ''), false);
    if v_needs_second then
      update findings set evidence = evidence || jsonb_build_object('second_review_pending', true) where id = p_finding;
      return 'second_review_needed';
    end if;
  end if;
  v_status := case p_decision when 'accept' then 'qa_accepted' when 'edit' then 'qa_edited' else 'qa_rejected' end;
  if p_decision = 'edit' and p_edited is not null then
    select * into e from sample_encounters where id = f.sample_encounter_id;
    select * into c from claims where id = e.claim_id;
    v_var := coalesce(p_edited->>'variance', f.evidence->>'variance');
    v_usd := coalesce((p_edited->>'dollar_impact')::numeric,
      case when p_edited ? 'supported' and f.evidence ? 'billed' then
        abs(rate_for(f.org_id, c.payer_id, p_edited->>'supported', c.pos) - rate_for(f.org_id, c.payer_id, f.evidence->>'billed', c.pos))
      else f.dollar_impact end);
    update findings set
      detail = coalesce(p_edited->>'rationale', detail),
      direction = case when v_var in ('undercode','missing_code') then 'undercode'::finding_direction
                       when v_var in ('overcode','unsupported') then 'overcode'::finding_direction else direction end,
      dollar_impact = round(v_usd, 2),
      title = case when p_edited ? 'supported' then title || ' (coder: ' || (p_edited->>'supported') || ')' else title end,
      evidence = (evidence - 'second_review_pending') || jsonb_build_object('coder_edit', p_edited, 'variance', v_var)
    where id = p_finding;
  else
    update findings set evidence = evidence - 'second_review_pending' where id = p_finding;
  end if;
  update findings set status = v_status where id = p_finding;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'update_finding', 'findings', p_finding);
  return v_status;
end $$;
create or replace function public.qa_add_finding(p_encounter uuid, p_category text, p_title text, p_direction text,
  p_dollar numeric, p_billed text default null, p_supported text default null, p_reason text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare e record; v_id uuid;
begin
  select * into e from sample_encounters where id = p_encounter;
  if e is null then raise exception 'Encounter not found'; end if;
  perform public.require_reviewer(e.org_id);
  insert into findings (run_id, org_id, engine, category, title, detail, provider_id, sample_encounter_id, direction, severity,
                        dollar_impact, evidence, status, fix_recommendation)
  values (e.run_id, e.org_id, 'chart_review', coalesce(p_category, 'em_level'), p_title, p_reason, e.provider_id, p_encounter,
          p_direction::finding_direction, 'medium', coalesce(p_dollar, 0),
          jsonb_build_object('rule', '9.7 coder-entered finding', 'variance', case p_direction when 'undercode' then 'undercode'
                             when 'overcode' then 'overcode' else 'match' end, 'billed', p_billed, 'supported', p_supported,
                             'coder_entered', true),
          'qa_edited', public.fix_for('chart_review', p_category))
  returning id into v_id;
  insert into qa_reviews (finding_id, org_id, coder_id, decision, reason) values (v_id, e.org_id, auth.uid(), 'edit', coalesce(p_reason, 'Coder-entered'));
  return v_id;
end $$;
create or replace function public.qa_complete_encounter(p_encounter uuid) returns text
language plpgsql security definer set search_path = public as $$
declare e record; v_open int; v_left int;
begin
  select * into e from sample_encounters where id = p_encounter;
  if e is null then raise exception 'Encounter not found'; end if;
  perform public.require_reviewer(e.org_id);
  select count(*) into v_open from findings where sample_encounter_id = p_encounter and status = 'open'
     and category <> 'ai_unavailable';
  if v_open > 0 then raise exception '% finding(s) still need a decision', v_open; end if;
  update findings set status = 'qa_rejected' where sample_encounter_id = p_encounter and category = 'ai_unavailable' and status = 'open';
  update sample_encounters set review_status = 'qa_complete', qa_completed_at = now(), qa_coder_id = coalesce(qa_coder_id, auth.uid())
   where id = p_encounter;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), e.org_id, 'qa_complete', 'sample_encounters', p_encounter);
  select count(*) into v_left from sample_encounters where run_id = e.run_id and review_status <> 'qa_complete';
  if v_left = 0 then
    perform public.score_tier2(e.run_id);
    return 'run_scoring';
  end if;
  return 'encounter_complete';
end $$;
create or replace function public.qa_agreement_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'by_prompt', (select coalesce(jsonb_agg(t), '[]') from (
        select pv.id as prompt_version_id, pv.task, pv.version, pv.model, pv.is_active,
               count(distinct a.sample_encounter_id) encounters, count(q.*) decisions,
               count(q.*) filter (where q.decision = 'accept') accepted,
               round(100.0 * count(q.*) filter (where q.decision = 'accept') / nullif(count(q.*), 0), 1) agreement_pct,
               (count(distinct a.sample_encounter_id) >= 50 and
                100.0 * count(q.*) filter (where q.decision = 'accept') / nullif(count(q.*), 0) < 90) as flagged
        from prompt_versions pv
        left join ai_reviews a on a.prompt_version_id = pv.id
        left join findings f on f.sample_encounter_id = a.sample_encounter_id and f.engine = 'chart_review'
                            and (f.evidence->>'ai_review_id')::uuid = a.id
        left join qa_reviews q on q.finding_id = f.id and not q.is_second_review
        where pv.task = 'chart_review' group by pv.id order by pv.version desc) t),
    'by_category', (select coalesce(jsonb_agg(t), '[]') from (
        select f.category, count(*) decisions, count(*) filter (where q.decision = 'accept') accepted,
               round(100.0 * count(*) filter (where q.decision = 'accept') / nullif(count(*), 0), 1) agreement_pct
        from qa_reviews q join findings f on f.id = q.finding_id
        where not q.is_second_review and not coalesce((f.evidence->>'coder_entered')::boolean, false) group by 1 order by 1) t),
    'by_coder', (select coalesce(jsonb_agg(t), '[]') from (
        select p.full_name coder, count(*) decisions, count(*) filter (where q.decision = 'accept') accepted,
               round(100.0 * count(*) filter (where q.decision = 'accept') / nullif(count(*), 0), 1) agreement_pct,
               round(avg(extract(epoch from (e.qa_completed_at - e.qa_started_at)) / 60)::numeric, 1) avg_minutes_per_encounter
        from qa_reviews q join profiles p on p.id = q.coder_id join findings f on f.id = q.finding_id
        left join sample_encounters e on e.id = f.sample_encounter_id
        where not q.is_second_review group by 1 order by 1) t));
end $$;
create or replace function public.score_tier2(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  run record; p record; v_pass numeric := get_setting('tier2.band_pass_pct', 95); v_imp numeric := get_setting('tier2.band_improve_pct', 85);
  v_days numeric; v_totals jsonb; v_lines int; v_over int; v_under int; v_enc int; v_vol numeric; v_us numeric; v_os numeric;
begin
  select * into run from audit_runs where id = p_run;
  v_days := greatest(run.period_end - run.period_start + 1, 1);
  delete from provider_scores where run_id = p_run;
  if run.baseline_run_id is not null then
    update findings f set severity = 'high', evidence = f.evidence || '{"recurring_after_education": true}'
    where f.run_id = p_run and f.engine = 'chart_review' and f.status in ('qa_accepted','qa_edited')
      and exists (select 1 from findings b where b.run_id = run.baseline_run_id and b.provider_id = f.provider_id
                  and b.category = f.category and b.status in ('qa_accepted','qa_edited'));
  end if;
  for p in select distinct provider_id from sample_encounters where run_id = p_run and provider_id is not null loop
    select count(*) + count(*) filter (where cl.modifiers && array['25','59','XE','XP','XS','XU'])
      into v_lines
    from sample_encounters e join claim_lines cl on cl.claim_id = e.claim_id
    where e.run_id = p_run and e.provider_id = p.provider_id;
    select count(*) filter (where f.direction = 'overcode'), count(*) filter (where f.direction = 'undercode'),
           coalesce(sum(f.dollar_impact) filter (where f.direction = 'undercode'), 0),
           coalesce(sum(f.dollar_impact) filter (where f.direction = 'overcode'), 0)
      into v_over, v_under, v_us, v_os
    from findings f where f.run_id = p_run and f.provider_id = p.provider_id and f.engine = 'chart_review'
      and f.status in ('qa_accepted','qa_edited') and f.category in ('em_level','procedure','modifier','note_unavailable');
    v_lines := greatest(v_lines, v_over + v_under, 1);
    select count(*) into v_enc from sample_encounters where run_id = p_run and provider_id = p.provider_id;
    select count(*) * 365.0 / v_days into v_vol from claims
     where org_id = run.org_id and provider_id = p.provider_id and dos between run.period_start and run.period_end;
    insert into provider_scores (run_id, provider_id, org_id, lines_reviewed, encounters_reviewed, accuracy_pct, overcode_pct,
                                 undercode_pct, undercode_sample_usd, overcode_sample_usd, undercode_usd, overcode_risk_usd, band)
    values (p_run, p.provider_id, run.org_id, v_lines, v_enc,
      round(100.0 * (v_lines - v_over - v_under) / v_lines, 2), round(100.0 * v_over / v_lines, 2), round(100.0 * v_under / v_lines, 2),
      round(v_us, 2), round(v_os, 2),
      round(v_us / greatest(v_enc, 1) * v_vol, 2), round(v_os / greatest(v_enc, 1) * v_vol, 2),
      case when 100.0 * (v_lines - v_over - v_under) / v_lines >= v_pass then 'Pass'
           when 100.0 * (v_lines - v_over - v_under) / v_lines >= v_imp then 'Needs improvement'
           else 'Focused review recommended' end);
  end loop;
  update findings f set priority_score = greatest(1, least(100, round(
      0.5 * coalesce(s.fin, 0) + 0.5 * case f.severity when 'critical' then 100 when 'high' then 75
                                              when 'medium' then 50 when 'low' then 25 else 0 end)))
  from (select id, case when dollar_impact > 0 then 100 * percent_rank() over (partition by (dollar_impact > 0) order by dollar_impact) end fin
        from findings where run_id = p_run) s
  where f.id = s.id;
  select jsonb_build_object(
    'encounters_sampled', (select count(*) from sample_encounters where run_id = p_run),
    'notes_unavailable', (select count(*) from sample_encounters where run_id = p_run and note_status = 'unavailable'),
    'lines_reviewed', sum(lines_reviewed),
    'accuracy_pct', round(100.0 * sum(lines_reviewed * accuracy_pct / 100) / nullif(sum(lines_reviewed), 0), 2),
    'undercode_sample_usd', coalesce(sum(undercode_sample_usd), 0), 'undercode_annual_usd', coalesce(sum(undercode_usd), 0),
    'overcode_sample_usd', coalesce(sum(overcode_sample_usd), 0), 'overcode_projected_usd', coalesce(sum(overcode_risk_usd), 0),
    'headline_usd', coalesce(sum(undercode_usd), 0),
    'compliance_items', (select jsonb_build_object('critical', count(*) filter (where severity = 'critical'),
        'high', count(*) filter (where severity = 'high'), 'medium', count(*) filter (where severity = 'medium'),
        'low', count(*) filter (where severity = 'low'))
        from findings where run_id = p_run and direction in ('overcode','compliance') and status in ('qa_accepted','qa_edited')),
    'label', 'Projected annual undercoding (illustrative, not a statistically valid extrapolation)')
  into v_totals from provider_scores where run_id = p_run;
  update audit_runs set status = 'scoring', totals = coalesce(totals, '{}') || v_totals where id = p_run;
  return v_totals;
end $$;
create or replace function public.reaudit_comparison(p_run uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with cur as (select * from audit_runs where id = p_run),
  base as (select b.* from audit_runs b join cur on cur.baseline_run_id = b.id),
  den as (
    select r.id run_id, round(100.0 * count(d.id) / nullif(count(cl.id), 0), 2) denial_rate_pct,
           coalesce(sum(cl.charge) filter (where d.id is not null), 0) * 365.0 / greatest(r.period_end - r.period_start + 1, 1) denied_usd_annual
    from audit_runs r join claims c on c.org_id = r.org_id and c.dos between r.period_start and r.period_end
    join claim_lines cl on cl.claim_id = c.id left join denials d on d.claim_line_id = cl.id
    where r.id in (select id from cur union all select id from base) group by r.id),
  em as (
    select r.id run_id, c.provider_id,
           round(100.0 * count(*) filter (where cl.cpt in ('99214','99215')) / nullif(count(*), 0), 2) top2_pct
    from audit_runs r join claims c on c.org_id = r.org_id and c.dos between r.period_start and r.period_end
    join claim_lines cl on cl.claim_id = c.id and cl.cpt between '99212' and '99215'
    where r.id in (select id from cur union all select id from base) group by r.id, c.provider_id)
  select jsonb_build_object(
    'baseline_run_id', (select id from base), 'baseline_period', (select jsonb_build_array(period_start, period_end) from base),
    'reaudit_period', (select jsonb_build_array(period_start, period_end) from cur),
    'denial_rate_pct', jsonb_build_object('baseline', (select denial_rate_pct from den where run_id = (select id from base)),
                                          'reaudit', (select denial_rate_pct from den where run_id = p_run)),
    'denied_usd_annual', jsonb_build_object('baseline', (select round(denied_usd_annual, 2) from den where run_id = (select id from base)),
                                            'reaudit', (select round(denied_usd_annual, 2) from den where run_id = p_run)),
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('provider', pr.full_name,
        'accuracy_pct', jsonb_build_object('baseline', bs.accuracy_pct, 'reaudit', cs.accuracy_pct),
        'overcode_pct', jsonb_build_object('baseline', bs.overcode_pct, 'reaudit', cs.overcode_pct),
        'undercode_pct', jsonb_build_object('baseline', bs.undercode_pct, 'reaudit', cs.undercode_pct),
        'em_top2_pct', jsonb_build_object('baseline', (select top2_pct from em where em.run_id = (select id from base) and em.provider_id = pr.id),
                                          'reaudit', (select top2_pct from em where em.run_id = p_run and em.provider_id = pr.id)),
        'undercoding_annual_usd', jsonb_build_object('baseline', bs.undercode_usd, 'reaudit', cs.undercode_usd),
        'dollars_recovered_est', greatest(0, coalesce(bs.undercode_usd, 0) - coalesce(cs.undercode_usd, 0)),
        'recurring_issues', (select count(*) from findings f where f.run_id = p_run and f.provider_id = pr.id
                             and coalesce((f.evidence->>'recurring_after_education')::boolean, false)))
        order by pr.full_name), '[]')
      from providers pr
      left join provider_scores bs on bs.run_id = (select id from base) and bs.provider_id = pr.id
      left join provider_scores cs on cs.run_id = p_run and cs.provider_id = pr.id
      where bs.provider_id is not null or cs.provider_id is not null))
$$;
create or replace function public.tier2_payload(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare run record; t jsonb; v jsonb;
begin
  select * into run from audit_runs where id = p_run;
  t := coalesce(run.totals, '{}');
  v := jsonb_build_object(
    'headline', jsonb_build_object('usd', coalesce((t->>'undercode_annual_usd')::numeric, 0),
      'label', 'Projected annual missed revenue from undercoding (illustrative)',
      'buckets', jsonb_build_object('undercoding_sample_usd', coalesce((t->>'undercode_sample_usd')::numeric, 0),
                                    'undercoding_annual_usd', coalesce((t->>'undercode_annual_usd')::numeric, 0)),
      'compliance', coalesce(t->'compliance_items', '{}')),
    'tier2', jsonb_build_object(
      'encounters_sampled', t->'encounters_sampled', 'notes_unavailable', t->'notes_unavailable',
      'lines_reviewed', t->'lines_reviewed', 'accuracy_pct', t->'accuracy_pct', 'sample_seed', run.sample_seed,
      'sample_size_per_provider', run.sample_size_per_provider,
      'undercoding', jsonb_build_object('sample_usd', t->'undercode_sample_usd', 'annual_estimate_usd', t->'undercode_annual_usd',
        'label', 'Illustrative, not a statistically valid extrapolation (10-encounter probe).'),
      'overcoding', jsonb_build_object('sample_usd', t->'overcode_sample_usd', 'projected_low_usd', t->'overcode_sample_usd',
        'projected_high_usd', t->'overcode_projected_usd',
        'label', 'Potential exposure identified by screening. This is not an overpayment determination.')),
    'kpis', '[]'::jsonb,
    'scorecards', (select coalesce(jsonb_agg(jsonb_build_object('provider_id', pr.id, 'name', pr.full_name,
        'specialty', pr.specialty, 'encounters_reviewed', s.encounters_reviewed, 'lines_reviewed', s.lines_reviewed,
        'accuracy_pct', s.accuracy_pct, 'band', s.band, 'overcode_pct', s.overcode_pct, 'undercode_pct', s.undercode_pct,
        'dollars_missed', s.undercode_usd, 'dollars_missed_sample', s.undercode_sample_usd,
        'dollars_at_risk', s.overcode_risk_usd, 'dollars_at_risk_sample', s.overcode_sample_usd,
        'mod25_rate_pct', (select round(100.0 * count(*) filter (where '25' = any(cl.modifiers)) / nullif(count(*), 0), 2)
                           from claims c join claim_lines cl on cl.claim_id = c.id
                           where c.provider_id = pr.id and c.dos between run.period_start and run.period_end and cl.cpt like '992%'),
        'em_distribution', (select jsonb_object_agg(cpt, pct) from (
            select cl.cpt, round(100.0 * count(*) / sum(count(*)) over (), 2) pct from claims c join claim_lines cl on cl.claim_id = c.id
            where c.provider_id = pr.id and c.dos between run.period_start and run.period_end and cl.cpt between '99212' and '99215'
            group by cl.cpt) d),
        'top_issues', (select coalesce(jsonb_agg(jsonb_build_object('title', f.title, 'severity', f.severity,
                        'dollar_impact', f.dollar_impact)), '[]') from (select * from findings f where f.run_id = p_run
                        and f.provider_id = pr.id and f.status in ('qa_accepted','qa_edited') and f.direction in ('overcode','undercode')
                        order by f.priority_score desc nulls last limit 3) f),
        'education_focus', (select case f.category when 'em_level' then 'E/M level selection (MDM or time)'
                              when 'modifier' then 'Modifier 25 and 59 documentation' when 'procedure' then 'Procedure documentation and units'
                              when 'note_unavailable' then 'Chart completion and record keeping' else 'Documentation to support the codes billed' end
                            from findings f where f.run_id = p_run and f.provider_id = pr.id and f.status in ('qa_accepted','qa_edited')
                            group by f.category order by count(*) desc limit 1))
        order by pr.full_name), '[]')
      from provider_scores s join providers pr on pr.id = s.provider_id where s.run_id = p_run));
  if run.baseline_run_id is not null then
    v := v || jsonb_build_object('comparison', public.reaudit_comparison(p_run));
  end if;
  return v;
end $$;
create or replace function public.tier2_encounter_detail(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare run record;
begin
  select * into run from audit_runs where id = p_run;
  if run is null or not public.can_see_phi(run.org_id) then raise exception 'Not allowed'; end if;
  if not public.is_internal_reviewer() and not exists (select 1 from reports where run_id = p_run and published_at is not null
                                                       and unpublished_at is null) then
    return '[]';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('encounter_id', e.id, 'dos', c.dos, 'provider', pr.full_name,
            'stratum', e.stratum, 'note_status', e.note_status,
            'billed', (select string_agg(cl.cpt || coalesce('-' || nullif(array_to_string(cl.modifiers, ','), ''), ''), ', ' order by cl.line_no)
                       from claim_lines cl where cl.claim_id = c.id),
            'findings', (select coalesce(jsonb_agg(jsonb_build_object('title', f.title, 'direction', f.direction,
                           'billed', f.evidence->>'billed', 'supported', coalesce(f.evidence->'coder_edit'->>'supported', f.evidence->>'supported'),
                           'rationale', f.detail, 'evidence', f.evidence->'quotes', 'dollar_impact', f.dollar_impact)), '[]')
                         from findings f where f.sample_encounter_id = e.id and f.status in ('qa_accepted','qa_edited')))
          order by pr.full_name, c.dos), '[]')
    from sample_encounters e join claims c on c.id = e.claim_id left join providers pr on pr.id = e.provider_id
    where e.run_id = p_run);
end $$;
create table if not exists action_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  run_id uuid references audit_runs(id) on delete cascade,
  finding_id uuid references findings(id) on delete set null,
  title text not null,
  owner text,
  type text not null check (type in ('education','template_fix','workflow_fix','ehr_setting')),
  due_date date,
  status text not null default 'open' check (status in ('open','in_progress','done')),
  completed_at timestamptz,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);
create table if not exists education_sessions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  provider_id uuid references providers(id),
  topic text not null,
  session_date date not null,
  trainer text,
  materials_link text,
  finding_ids uuid[] default '{}',
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);
alter table action_items enable row level security;
alter table education_sessions enable row level security;
drop policy if exists action_items_read on action_items;
drop policy if exists education_sessions_read on education_sessions;
create policy action_items_read on action_items for select to authenticated using (public.is_member(org_id));
create policy education_sessions_read on education_sessions for select to authenticated using (public.is_member(org_id));
create or replace function public.can_manage_actions(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_practice_user(p_org) or (public.is_internal_reviewer() and public.is_member(p_org))
$$;
create or replace function public.save_action_item(p_id uuid, p_run uuid, p_finding uuid, p_title text, p_type text,
  p_owner text, p_due date, p_status text, p_notes text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_id uuid := p_id; v_title text := p_title;
begin
  if p_id is not null then select org_id into v_org from action_items where id = p_id;
  else select org_id into v_org from audit_runs where id = p_run; end if;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  if v_title is null and p_finding is not null then
    select coalesce(fix_recommendation, title) into v_title from findings where id = p_finding and org_id = v_org;
  end if;
  if coalesce(trim(v_title), '') = '' then raise exception 'Title is required'; end if;
  if p_id is null then
    insert into action_items (org_id, run_id, finding_id, title, owner, type, due_date, status, notes, created_by)
    values (v_org, p_run, p_finding, v_title, p_owner, coalesce(p_type, 'template_fix'), p_due, coalesce(p_status, 'open'), p_notes, auth.uid())
    returning id into v_id;
  else
    update action_items set title = v_title, owner = p_owner, type = coalesce(p_type, type), due_date = p_due,
      status = coalesce(p_status, status), notes = p_notes,
      completed_at = case when coalesce(p_status, status) = 'done' then coalesce(completed_at, now()) else null end
    where id = p_id;
  end if;
  return v_id;
end $$;
create or replace function public.log_education_session(p_provider uuid, p_topic text, p_date date, p_trainer text,
  p_link text, p_finding_ids uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_id uuid;
begin
  select org_id into v_org from providers where id = p_provider;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  insert into education_sessions (org_id, provider_id, topic, session_date, trainer, materials_link, finding_ids, created_by)
  values (v_org, p_provider, p_topic, p_date, p_trainer, p_link, coalesce(p_finding_ids, '{}'), auth.uid()) returning id into v_id;
  return v_id;
end $$;
create or replace function public.start_reaudit(p_baseline_run uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare b record; v_start date; v_end date; v_run uuid; v_focus text[]; v_n int;
begin
  select * into b from audit_runs where id = p_baseline_run;
  if b is null or not (public.is_org_owner(b.org_id) or public.is_admin()) then raise exception 'Audit not found'; end if;
  if b.tier <> 2 or b.status <> 'complete' then raise exception 'A re-audit starts from a finished Tier 2 audit'; end if;
  select coalesce(max(session_date), b.finished_at::date) into v_start from education_sessions where org_id = b.org_id;
  v_end := v_start + 90;
  if not exists (select 1 from claims where org_id = b.org_id and dos > v_start and dos <= v_end) then
    raise exception 'Upload claim data for the 90 days after % first', v_start;
  end if;
  select array_agg(distinct e.service_type) into v_focus from sample_encounters e
   where e.run_id = p_baseline_run and exists (select 1 from findings f where f.sample_encounter_id = e.id
                                               and f.status in ('qa_accepted','qa_edited') and f.direction in ('overcode','undercode'));
  insert into audit_runs (org_id, tier, status, period_start, period_end, sample_seed, sample_size_per_provider,
                          baseline_run_id, source_run_id, started_at)
  values (b.org_id, 2, 'awaiting_notes', v_start + 1, v_end, (floor(random() * 9e15))::bigint, b.sample_size_per_provider,
          p_baseline_run, b.source_run_id, now())
  returning id into v_run;
  v_n := public.create_sample(v_run, v_focus);
  if v_n = 0 then raise exception 'No encounters found in the re-audit period'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), b.org_id, 'start_reaudit', 'audit_runs', v_run);
  return v_run;
end $$;
do $$
declare f text;
begin
  foreach f in array array['create_chart_findings(uuid,uuid)','score_tier2(uuid)','tier2_payload(uuid)',
    'review_context(uuid)','reaudit_comparison(uuid)','create_sample(uuid,text[])','rate_for(uuid,uuid,text,text)',
    'require_reviewer(uuid)','can_manage_actions(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['request_tier2(uuid,int)','mark_note_unavailable(uuid,boolean)','start_chart_review(uuid)',
    'qa_queue()','qa_encounter(uuid)','qa_decide(uuid,text,jsonb,text)','qa_add_finding(uuid,text,text,text,numeric,text,text,text)',
    'qa_complete_encounter(uuid)','qa_agreement_stats()','tier2_encounter_detail(uuid)',
    'save_action_item(uuid,uuid,uuid,text,text,text,date,text,text)',
    'log_education_session(uuid,text,date,text,text,uuid[])','start_reaudit(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant all on action_items, education_sessions to service_role;