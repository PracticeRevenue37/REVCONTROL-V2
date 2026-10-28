create or replace function public.admin_alerts_for_job() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(a), '[]') from (
    select 'failed_run' as kind, format('%s audit run failed (%s)', o.name, r.id) as message, r.created_at as at
      from audit_runs r join organizations o on o.id = r.org_id where r.status = 'failed' and r.created_at > now() - interval '7 days'
    union all
    select 'reference_refresh', format('Reference refresh failed: %s', dataset), loaded_at from ref_datasets where status = 'failed'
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
$$;
create or replace function public.admin_alerts() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then public.admin_alerts_for_job() else '[]'::jsonb end
$$;
create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_week timestamptz := date_trunc('week', now()); v jsonb;
begin
  if not public.internal_aal_ok() or public.current_app_role() not in ('admin','sales','coder') then
    raise exception 'Internal staff only';
  end if;
  select jsonb_build_object(
    'this_week', jsonb_build_object(
      'signups', (select count(*) from organizations where not coalesce(is_internal, false) and created_at >= v_week and public.is_member(id)),
      'uploads', (select count(*) from files where created_at >= v_week and parent_file_id is null and public.is_member(org_id)),
      'reports_delivered', (select count(*) from reports where published_at >= v_week and public.is_member(org_id)),
      'tier2_requests', (select count(*) from audit_runs where tier = 2 and created_at >= v_week and public.is_member(org_id))),
    'funnel', (select jsonb_build_object(
        'signed_up', count(*),
        'baa_signed', count(*) filter (where exists (select 1 from baa_agreements b where b.org_id = o.id)),
        'data_uploaded', count(*) filter (where exists (select 1 from files f where f.org_id = o.id) or o.phi_purged_at is not null),
        'report_delivered', count(*) filter (where exists (select 1 from reports r where r.org_id = o.id and r.published_at is not null)),
        'call_booked', count(*) filter (where o.call_booked_at is not null),
        'tier2', count(*) filter (where exists (select 1 from audit_runs r where r.org_id = o.id and r.tier = 2)))
      from organizations o where not coalesce(o.is_internal, false) and public.is_member(o.id)),
    'funnel_by_campaign', (select coalesce(jsonb_agg(t order by t.signed_up desc), '[]') from (
        select coalesce(o.utm->>'utm_campaign', '(none)') campaign, coalesce(o.utm->>'utm_source', '(direct)') source,
               count(*) signed_up,
               count(*) filter (where exists (select 1 from baa_agreements b where b.org_id = o.id)) baa_signed,
               count(*) filter (where exists (select 1 from files f where f.org_id = o.id)) data_uploaded,
               count(*) filter (where exists (select 1 from reports r where r.org_id = o.id and r.published_at is not null)) report_delivered,
               count(*) filter (where o.call_booked_at is not null) call_booked,
               count(*) filter (where exists (select 1 from audit_runs r where r.org_id = o.id and r.tier = 2)) tier2
        from organizations o where not coalesce(o.is_internal, false) and public.is_member(o.id) group by 1, 2) t),
    'failing_runs', (select coalesce(jsonb_agg(jsonb_build_object('run_id', r.id, 'org_id', r.org_id, 'org', o.name, 'tier', r.tier,
          'status', r.status, 'created_at', r.created_at,
          'failed_engines', (select jsonb_agg(engine) from engine_jobs j where j.run_id = r.id and j.status = 'failed'))), '[]')
        from audit_runs r join organizations o on o.id = r.org_id
        where public.is_member(r.org_id) and (r.status = 'failed'
          or (r.status in ('queued','running','scoring') and r.created_at < now() - interval '30 minutes' and r.tier = 1))),
    'alerts', public.admin_alerts(),
    'cost', (select jsonb_build_object(
        'tier2_runs', (select count(*) from audit_runs r where r.tier = 2 and public.is_member(r.org_id)),
        'ai_usd', round(coalesce(sum(a.input_tokens), 0) / 1e6 * get_setting('cost.token_price_input_per_mtok', 3)
                  + coalesce(sum(a.output_tokens), 0) / 1e6 * get_setting('cost.token_price_output_per_mtok', 15), 2),
        'coder_minutes', round(coalesce((select sum(extract(epoch from (e.qa_completed_at - e.qa_started_at)) / 60)
                          from sample_encounters e where e.qa_completed_at is not null and public.is_member(e.org_id)), 0)::numeric, 1),
        'coder_usd', round(coalesce((select sum(extract(epoch from (e.qa_completed_at - e.qa_started_at)) / 60)
                          from sample_encounters e where e.qa_completed_at is not null and public.is_member(e.org_id)), 0)::numeric
                          * get_setting('cost.coder_cost_per_minute', 0.75), 2))
        from ai_reviews a where public.is_member(a.org_id)))
  into v;
  v := v || jsonb_build_object('cost', (v->'cost') || jsonb_build_object('cost_per_tier2_audit',
          round(((v->'cost'->>'ai_usd')::numeric + (v->'cost'->>'coder_usd')::numeric) / nullif((v->'cost'->>'tier2_runs')::numeric, 0), 2)));
  return v;
end $$;
create or replace function public.admin_emails() returns setof text
language sql stable security definer set search_path = public as $$
  select u.email::text from profiles p join auth.users u on u.id = p.id where p.role = 'admin'
$$;
create or replace function public.admin_org_list(p_search text default null, p_status text default null)
returns table (id uuid, name text, specialty text, lead_status text, is_client boolean, created_at timestamptz,
  provider_count int, headline_usd numeric, last_run_status text, coders text, sales_reps text, crm_lead_id text, utm_campaign text)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.specialty, o.lead_status, coalesce(o.is_client, false), o.created_at, o.provider_count,
    (select (r.totals->>'headline_usd')::numeric from audit_runs r where r.org_id = o.id and r.tier = 1 and r.status = 'complete'
      order by r.finished_at desc nulls last limit 1),
    (select r.status::text from audit_runs r where r.org_id = o.id order by r.created_at desc limit 1),
    (select string_agg(p.full_name, ', ') from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id and a.assignment = 'coder'),
    (select string_agg(p.full_name, ', ') from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id and a.assignment = 'sales'),
    o.crm_lead_id, o.utm->>'utm_campaign'
  from organizations o
  where not coalesce(o.is_internal, false) and public.internal_aal_ok()
    and public.current_app_role() in ('admin','sales','coder') and public.is_member(o.id)
    and (p_search is null or o.name ilike '%' || p_search || '%')
    and (p_status is null or o.lead_status = p_status)
  order by o.created_at desc
$$;
create or replace function public.admin_org_detail(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_phi boolean;
begin
  if public.current_app_role() not in ('admin','sales','coder') or not public.is_member(p_org) then raise exception 'Not allowed'; end if;
  v_phi := public.can_see_phi(p_org);
  select jsonb_build_object(
    'org', to_jsonb(o) - 'contact_consent_ip',
    'owner', (select jsonb_build_object('name', p.full_name, 'email', u.email, 'phone', p.phone) from profiles p
              join auth.users u on u.id = p.id where p.org_id = o.id and p.role = 'practice_owner' limit 1),
    'baa', (select coalesce(jsonb_agg(jsonb_build_object('version', b.baa_version, 'signer', b.signer_name, 'title', b.signer_title,
             'signed_at', b.signed_at, 'ip', host(b.signed_ip)) order by b.signed_at), '[]') from baa_agreements b where b.org_id = o.id),
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'npi', p.npi,
             'specialty', p.specialty)), '[]') from providers p where p.org_id = o.id),
    'files', case when v_phi then (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.original_name,
             'type', f.detected_type, 'status', f.status, 'rows', f.row_count, 'created_at', f.created_at) order by f.created_at desc), '[]')
             from files f where f.org_id = o.id and f.parent_file_id is null) end,
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'tier', r.tier, 'status', r.status, 'created_at', r.created_at,
             'finished_at', r.finished_at, 'headline_usd', r.totals->'headline_usd',
             'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', rp.id, 'version', rp.version, 'published_at', rp.published_at,
                          'unpublished_at', rp.unpublished_at, 'hold_reason', rp.hold_reason, 'change_note', rp.change_note)
                          order by rp.version), '[]') from reports rp where rp.run_id = r.id),
             'engines', (select coalesce(jsonb_agg(jsonb_build_object('engine', j.engine, 'status', j.status, 'error', j.error,
                          'attempts', j.attempts) order by j.engine), '[]') from engine_jobs j where j.run_id = r.id))
             order by r.created_at desc), '[]') from audit_runs r where r.org_id = o.id),
    'assignments', (select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'name', p.full_name, 'assignment', a.assignment)), '[]')
             from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id),
    'crm', (select coalesce(jsonb_agg(jsonb_build_object('event', c.event, 'status', c.status, 'at', c.at, 'note', c.note)
             order by c.at desc), '[]') from (select * from crm_sync_log where org_id = o.id order by at desc limit 20) c),
    'deletion_requests', (select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at desc), '[]') from deletion_requests d where d.org_id = o.id),
    'connection_requests', (select coalesce(jsonb_agg(jsonb_build_object('option', s.option, 'pm_system', s.pm_system,
             'created_at', s.created_at)), '[]') from system_connection_requests s where s.org_id = o.id),
    'audit_log', case when public.is_admin() then (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'action', l.action,
             'entity', l.entity, 'actor', p.full_name) order by l.at desc), '[]')
             from (select * from audit_log where org_id = o.id order by at desc limit 100) l left join profiles p on p.id = l.actor_id) end)
  into v from organizations o where o.id = p_org;
  return v;
end $$;
create or replace function public.admin_assign(p_org uuid, p_user uuid, p_assignment text, p_add boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_add then
    if not exists (select 1 from profiles where id = p_user and role::text = case when p_assignment = 'coder' then 'coder' else 'sales' end
                   or (id = p_user and role = 'admin')) then
      raise exception 'User does not have the % role', p_assignment;
    end if;
    insert into org_assignments (user_id, org_id, assignment) values (p_user, p_org, p_assignment) on conflict do nothing;
  else
    delete from org_assignments where user_id = p_user and org_id = p_org and assignment = p_assignment;
  end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), p_org,
    case when p_add then 'assign_' else 'unassign_' end || p_assignment, 'profiles', p_user);
end $$;
create or replace function public.admin_set_client(p_org uuid, p_is_client boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update organizations set is_client = p_is_client where id = p_org;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), p_org, 'set_client', 'organizations', p_org);
end $$;
create or replace function public.admin_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update engine_settings set value = p_value, updated_by = auth.uid(), updated_at = now() where key = p_key;
  if not found then raise exception 'Unknown setting %', p_key; end if;
  insert into audit_log (actor_id, action, entity) values (auth.uid(), 'update_setting:' || p_key, 'engine_settings');
end $$;
create or replace function public.admin_save_fix_template(p_engine text, p_category text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if coalesce(trim(p_text), '') = '' then
    delete from fix_templates where engine = p_engine and category = coalesce(p_category, '*');
  else
    insert into fix_templates (engine, category, text, updated_at) values (p_engine, coalesce(p_category, '*'), trim(p_text), now())
    on conflict (engine, category) do update set text = excluded.text, updated_at = now();
  end if;
  insert into audit_log (actor_id, action, entity) values (auth.uid(), 'update_fix_template:' || p_engine || '/' || coalesce(p_category, '*'), 'fix_templates');
end $$;
create or replace function public.admin_save_specialty_rule(p_id uuid, p_active boolean, p_definition jsonb, p_severity text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update specialty_rules set active = coalesce(p_active, active), definition = coalesce(p_definition, definition),
    severity = coalesce(p_severity::severity, severity) where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'update_specialty_rule', 'specialty_rules', p_id);
end $$;
create or replace function public.admin_create_prompt_version(p_task text, p_body text, p_model text, p_activate boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_ver int;
begin
  perform public.require_admin();
  select coalesce(max(version), 0) + 1 into v_ver from prompt_versions where task = p_task;
  if p_activate then update prompt_versions set is_active = false where task = p_task; end if;
  insert into prompt_versions (task, version, body, model, is_active, created_by)
  values (p_task, v_ver, p_body, p_model, p_activate, auth.uid()) returning id into v_id;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'create_prompt_version', 'prompt_versions', v_id);
  return v_id;
end $$;
create or replace function public.admin_activate_prompt(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_task text;
begin
  perform public.require_admin();
  select task into v_task from prompt_versions where id = p_id;
  update prompt_versions set is_active = (id = p_id) where task = v_task;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'activate_prompt_version', 'prompt_versions', p_id);
end $$;
create or replace function public.admin_list_users() returns table (user_id uuid, full_name text, email text, role app_role,
  mfa_enrolled boolean, last_sign_in_at timestamptz, created_at timestamptz, assignments int)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, u.email::text, p.role,
         exists (select 1 from auth.mfa_factors m where m.user_id = p.id and m.status = 'verified'),
         u.last_sign_in_at, p.created_at, (select count(*)::int from org_assignments a where a.user_id = p.id)
  from profiles p join auth.users u on u.id = p.id
  where public.is_admin() and p.org_id = '00000000-0000-0000-0000-000000000001'
  order by p.role, p.full_name
$$;
create or replace function public.admin_set_user_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_role not in ('coder','sales','admin') then raise exception 'Internal roles only'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'You cannot remove your own admin role'; end if;
  update profiles set role = p_role::app_role where id = p_user and org_id = '00000000-0000-0000-0000-000000000001';
  if not found then raise exception 'Internal user not found'; end if;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'set_role:' || p_role, 'profiles', p_user);
end $$;
create or replace function public.admin_audit_log(p_org uuid default null, p_actor uuid default null, p_action text default null,
  p_from date default null, p_to date default null, p_limit int default 200, p_offset int default 0)
returns table (id bigint, at timestamptz, actor text, org text, action text, entity text, entity_id uuid, ip text)
language sql stable security definer set search_path = public as $$
  select l.id, l.at, coalesce(p.full_name, case when l.actor_id is null then 'system' end), o.name, l.action, l.entity, l.entity_id, host(l.ip)
  from audit_log l left join profiles p on p.id = l.actor_id left join organizations o on o.id = l.org_id
  where public.is_admin()
    and (p_org is null or l.org_id = p_org) and (p_actor is null or l.actor_id = p_actor)
    and (p_action is null or l.action ilike '%' || p_action || '%')
    and (p_from is null or l.at >= p_from) and (p_to is null or l.at < p_to + 1)
  order by l.at desc limit least(coalesce(p_limit, 200), 5000) offset coalesce(p_offset, 0)
$$;
create or replace function public.admin_exclusion_queue(p_all boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'org', o.name, 'org_id', c.org_id, 'run_id', c.run_id,
    'subject_type', c.subject_type, 'subject_name', c.subject_name, 'subject_npi', c.subject_npi, 'source', c.source,
    'result', c.result, 'matched_record', c.matched_record, 'data_version', c.data_version, 'checked_at', c.checked_at,
    'review_decision', c.review_decision, 'review_note', c.review_note, 'reviewed_at', c.reviewed_at,
    'reviewer', (select full_name from profiles where id = c.reviewed_by)) order by c.checked_at), '[]')
  from exclusion_checks c join organizations o on o.id = c.org_id
  where public.is_admin() and c.result <> 'clear' and (p_all or c.review_decision is null)
$$;
create or replace function public.admin_review_exclusion(p_check uuid, p_decision text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  perform public.require_admin();
  if p_decision not in ('confirmed','cleared') then raise exception 'Decision must be confirmed or cleared'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Please record how you verified this (e.g. NPI / DOB checked)'; end if;
  update exclusion_checks set review_decision = p_decision, review_note = trim(p_note), reviewed_by = auth.uid(), reviewed_at = now(),
         result = case when p_decision = 'confirmed' then 'confirmed_match' else result end
  where id = p_check returning * into c;
  if c is null then raise exception 'Check not found'; end if;
  perform public.sync_exclusion_findings(c.run_id);
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), c.org_id, 'exclusion_' || p_decision, 'exclusion_checks', p_check);
  return jsonb_build_object('run_id', c.run_id, 'still_held', public.run_hold_reason(c.run_id) is not null);
end $$;
create or replace function public.admin_rerun_engine(p_run uuid, p_engine text) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  perform public.require_admin();
  select org_id into v_org from audit_runs where id = p_run;
  update engine_jobs set status = 'queued', error = null, attempts = 0 where run_id = p_run and engine = p_engine;
  if not found then raise exception 'Engine job not found'; end if;
  update audit_runs set status = 'queued' where id = p_run;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'rerun_engine:' || p_engine, 'audit_runs', p_run);
end $$;
create or replace function public.admin_unpublish_report(p_report uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  perform public.require_admin();
  if coalesce(trim(p_note), '') = '' then raise exception 'A change note is required'; end if;
  update reports set unpublished_at = now(), change_note = trim(p_note) where id = p_report and unpublished_at is null returning * into r;
  if r is null then raise exception 'Report not found or already unpublished'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), r.org_id, 'unpublish_report', 'reports', p_report);
end $$;
create or replace function public.admin_update_finding(p_finding uuid, p_title text, p_detail text, p_severity text,
  p_dollar numeric, p_hide boolean) returns void
language plpgsql security definer set search_path = public as $$
declare f record;
begin
  perform public.require_admin();
  update findings set title = coalesce(p_title, title), detail = coalesce(p_detail, detail),
    severity = coalesce(p_severity::severity, severity), dollar_impact = coalesce(p_dollar, dollar_impact),
    status = case when p_hide then 'qa_rejected' else status end
  where id = p_finding returning * into f;
  if f is null then raise exception 'Finding not found'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'update_finding', 'findings', p_finding);
end $$;
create or replace function public.admin_decide_deletion(p_request uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  perform public.require_admin();
  update deletion_requests set status = case when p_approve then 'approved' else 'rejected' end, approved_by = auth.uid()
  where id = p_request and status = 'pending' returning * into d;
  if d is null then raise exception 'Request not found or already decided'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), d.org_id, case when p_approve then 'approve_deletion' else 'reject_deletion' end, 'deletion_requests', p_request);
end $$;
do $$
declare f text;
begin
  foreach f in array array['my_context()','list_team()','remove_team_member(uuid,uuid)','request_deletion()',
    'admin_dashboard()','admin_alerts()','admin_org_list(text,text)','admin_org_detail(uuid)','admin_assign(uuid,uuid,text,boolean)',
    'admin_set_client(uuid,boolean)','admin_set_setting(text,jsonb)','admin_save_fix_template(text,text,text)',
    'admin_save_specialty_rule(uuid,boolean,jsonb,text)','admin_create_prompt_version(text,text,text,boolean)',
    'admin_activate_prompt(uuid)','admin_list_users()','admin_set_user_role(uuid,text)',
    'admin_audit_log(uuid,uuid,text,date,date,int,int)','admin_exclusion_queue(boolean)',
    'admin_review_exclusion(uuid,text,text)','admin_rerun_engine(uuid,text)','admin_unpublish_report(uuid,text)',
    'admin_update_finding(uuid,text,text,text,numeric,boolean)','admin_decide_deletion(uuid,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['internal_aal_ok()','owner_email(uuid)','queue_email(uuid,text,jsonb,text,text)',
    'purge_org_phi(uuid,text)','retention_due()','require_admin()','admin_alerts_for_job()','admin_emails()','org_for_owner_email(text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
grant execute on function public.internal_aal_ok() to authenticated;
revoke all on function public.invitation_info(text) from public;
grant execute on function public.invitation_info(text) to anon, authenticated;
grant all on email_outbox, ref_datasets to service_role;
grant usage, select on sequence email_outbox_id_seq to service_role;
drop policy if exists specialty_rules_read on specialty_rules;
create policy specialty_rules_read on specialty_rules for select to authenticated using (true);