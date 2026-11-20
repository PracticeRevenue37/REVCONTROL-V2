-- PROPOSAL ONLY. NOT APPLIED. Summit TEST only; no deletes or amount/event updates.
BEGIN;
LOCK TABLE public.recovery_ledger IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.recovery_events IN SHARE MODE;
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.organizations WHERE id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd' AND is_test)
 OR NOT EXISTS(SELECT 1 FROM public.engine_settings WHERE key='uploads.accept_real' AND value='false'::jsonb)
 THEN RAISE EXCEPTION 'TEST_OR_UPLOAD_GUARD_FAILED'; END IF;
 IF (SELECT md5(jsonb_agg(to_jsonb(l) ORDER BY id)::text) FROM public.recovery_ledger l WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd') IS DISTINCT FROM '10023e1c17c7a6149887096572b43dd8'
 OR (SELECT md5(jsonb_agg(to_jsonb(e) ORDER BY id)::text) FROM public.recovery_events e WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd') IS DISTINCT FROM '28c5f9688de8366016b271f86260adf4'
 THEN RAISE EXCEPTION 'LEDGER_OR_EVENTS_CHANGED_REFRESH_PROPOSAL'; END IF;
END $guard$;

ALTER TABLE public.recovery_ledger DROP CONSTRAINT recovery_ledger_status_check;
ALTER TABLE public.recovery_ledger ADD CONSTRAINT recovery_ledger_status_check
 CHECK(status IN ('identified','in_progress','won_awaiting_payment','recovered','written_off','not_pursued','superseded'));
-- Guard every exact current definition, then assert replacement readback before any status changes.
DO $patch$
DECLARE actual text;
BEGIN
 IF md5(pg_get_functiondef('public._recovery_stats(uuid[])'::regprocedure)) IS DISTINCT FROM '3bb376d2c32c45fc6aecea7440a76b8d' THEN RAISE EXCEPTION '_RECOVERY_STATS_BASELINE_CHANGED'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public._recovery_stats(p_orgs uuid[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with l as (select * from recovery_ledger where org_id = any(p_orgs) and status <> 'superseded')
  select jsonb_build_object(
    'lines', (select count(*) from l),
    'identified', (select coalesce(sum(identified_amount), 0) from l),
    'recovered', (select coalesce(sum(recovered_amount), 0) from l where status = 'recovered'),
    'in_progress_paid', (select coalesce(sum(recovered_amount), 0) from l where status in ('in_progress','won_awaiting_payment')),
    'open', (select coalesce(sum(identified_amount), 0) from l where status in ('identified','in_progress','won_awaiting_payment')),
    'won_awaiting', (select coalesce(sum((evidence->>'won_amount')::numeric), 0) from l where status = 'won_awaiting_payment'),
    'written_off', (select coalesce(sum(identified_amount), 0) from l where status = 'written_off'),
    'not_pursued', (select coalesce(sum(identified_amount), 0) from l where status = 'not_pursued'),
    'recovered_lines', (select count(*) from l where status = 'recovered'),
    'recovered_pct', (select round(100 * coalesce(sum(recovered_amount) filter (where status = 'recovered'), 0) / nullif(sum(identified_amount), 0), 1) from l),
    'avg_days', (select round(avg(greatest(recovered_at - identified_at, 0)), 1) from l where status = 'recovered' and recovered_at is not null),
    'by_month', (select coalesce(jsonb_agg(m order by m.month), '[]') from (
        select mo as month,
          coalesce(sum(identified_amount) filter (where to_char(identified_at, 'YYYY-MM') = mo), 0) identified,
          coalesce(sum(recovered_amount) filter (where status = 'recovered' and to_char(recovered_at, 'YYYY-MM') = mo), 0) recovered,
          coalesce(sum(identified_amount) filter (where status in ('identified','in_progress','won_awaiting_payment') and to_char(identified_at, 'YYYY-MM') = mo), 0) open
        from l, (select distinct to_char(identified_at, 'YYYY-MM') mo from l union select distinct to_char(recovered_at, 'YYYY-MM') from l where recovered_at is not null) ms
        group by mo) m),
    'by_category', (select coalesce(jsonb_agg(c order by c.identified desc), '[]') from (
        select engine, category, count(*) lines, sum(identified_amount) identified,
          coalesce(sum(recovered_amount) filter (where status = 'recovered'), 0) recovered,
          coalesce(sum(identified_amount) filter (where status in ('identified','in_progress','won_awaiting_payment')), 0) open
        from l group by engine, category) c))
$function$;$definition$;
 actual:=pg_get_functiondef('public._recovery_stats(uuid[])'::regprocedure);
 IF md5(actual) IS DISTINCT FROM '1747ae69ae41a07a1fc9b30e8c992273' THEN RAISE EXCEPTION '_RECOVERY_STATS_POSTCHECK_FAILED'; END IF;
  IF position('with l as (select * from recovery_ledger where org_id = any(p_orgs) and status <> ''superseded'')' in actual)=0
   OR (length(actual)-length(replace(actual,'status <> ''superseded''','')))/length('status <> ''superseded''')<>1
   THEN RAISE EXCEPTION 'STATS_FILTER_POSITION_OR_COUNT_WRONG'; END IF;
END $patch$;

DO $patch$
DECLARE actual text;
BEGIN
 IF md5(pg_get_functiondef('public.recovery_reconciliation(uuid)'::regprocedure)) IS DISTINCT FROM 'cb72bdb305d8de479b6195a97867aa54' THEN RAISE EXCEPTION 'RECOVERY_RECONCILIATION_BASELINE_CHANGED'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public.recovery_reconciliation(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_run uuid; v_res jsonb;
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  select r.run_id into v_run from reports r where r.org_id = p_org and r.published_at is not null and r.unpublished_at is null
   order by r.published_at desc limit 1;
  if v_run is null then return null; end if;
  with f as (select * from findings where run_id = v_run and coalesce(status, 'open') <> 'rejected' and coalesce(dollar_impact, 0) > 0),
       l as (select * from recovery_ledger where org_id = p_org and run_id = v_run and status <> 'superseded')
  select jsonb_build_object('run_id', v_run,
    'denials_report', (select coalesce(sum(dollar_impact), 0) from f where engine = 'denials' and category = 'recoverable'),
    'denials_ledger', (select coalesce(sum(identified_amount), 0) from l where kind = 'denial'),
    'underpay_report', (select coalesce(sum(dollar_impact), 0) from f where engine = 'underpayment'),
    'underpay_period', (select coalesce(sum((evidence->>'period_variance_usd')::numeric), 0) from f where engine = 'underpayment'),
    'underpay_ledger', (select coalesce(sum(identified_amount), 0) from l where kind = 'underpayment'),
    'ar_report', (select coalesce(sum(dollar_impact), 0) from f where engine = 'ar' and category = 'aged_ar'),
    'ar_ledger', (select coalesce(sum(identified_amount), 0) from l where engine = 'ar'),
    'bundling_report', (select coalesce(sum(dollar_impact), 0) from f where engine = 'ncci' and category = 'ptp_missing_modifier'),
    'bundling_ledger', (select coalesce(sum(identified_amount), 0) from l where engine = 'ncci'),
    'prevention', (select coalesce(sum(dollar_impact), 0) from f where engine = 'denials' and category not in ('recoverable', 'timely_filing')),
    'ledger_other_runs', (select coalesce(sum(identified_amount), 0) from recovery_ledger where org_id = p_org and run_id is distinct from v_run and status <> 'superseded'))
  into v_res;
  return v_res;
end $function$;$definition$;
 actual:=pg_get_functiondef('public.recovery_reconciliation(uuid)'::regprocedure);
 IF md5(actual) IS DISTINCT FROM '47d453c073bb403bfb43fa9059a45b02' THEN RAISE EXCEPTION 'RECOVERY_RECONCILIATION_POSTCHECK_FAILED'; END IF;
END $patch$;

DO $patch$
DECLARE actual text;
BEGIN
 IF md5(pg_get_functiondef('public.recovery_admin_totals(boolean)'::regprocedure)) IS DISTINCT FROM '668699845f0875a2cac991bb03389fde' THEN RAISE EXCEPTION 'RECOVERY_ADMIN_TOTALS_BASELINE_CHANGED'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public.recovery_admin_totals(p_include_test boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_orgs uuid[];
begin
  if not (public.is_admin() or (public.current_app_role() = 'sales' and public.internal_aal_ok())) then raise exception 'Not allowed'; end if;
  select coalesce(array_agg(id), '{}') into v_orgs from organizations
   where coalesce(is_internal, false) = false and (p_include_test or not is_test);
  return public._recovery_stats(v_orgs) || jsonb_build_object('clients',
    (select count(distinct org_id) from recovery_ledger where org_id = any(v_orgs) and status <> 'superseded'),
    'clients_with_recoveries', (select count(distinct org_id) from recovery_ledger where org_id = any(v_orgs) and status = 'recovered'));
end $function$;$definition$;
 actual:=pg_get_functiondef('public.recovery_admin_totals(boolean)'::regprocedure);
 IF md5(actual) IS DISTINCT FROM '2c5c2e12abf0137354639de7e116846b' THEN RAISE EXCEPTION 'RECOVERY_ADMIN_TOTALS_POSTCHECK_FAILED'; END IF;
END $patch$;

DO $patch$
DECLARE actual text;
BEGIN
 IF md5(pg_get_functiondef('public.recovery_limits_view(uuid)'::regprocedure)) IS DISTINCT FROM 'bcb64ea3f8d6f1cfcf9db0d02719cb35' THEN RAISE EXCEPTION 'RECOVERY_LIMITS_VIEW_BASELINE_CHANGED'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public.recovery_limits_view(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare lim recovery_limits; v_min numeric;
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  select * into lim from recovery_limits where org_id = p_org;
  v_min := coalesce(lim.min_line_usd, 25);
  return jsonb_build_object('min_line_usd', v_min, 'max_lines_month', lim.max_lines_month, 'fee_pct', lim.fee_pct,
    'worked_this_month', public.recovery_worked_this_month(p_org),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'deadline', public.recovery_line_deadline(l.id),
        'below_min', l.identified_amount < v_min, 'skip_reason', l.skip_reason))
      from recovery_ledger l where l.org_id = p_org and l.status <> 'superseded'), '[]'));
end $function$;$definition$;
 actual:=pg_get_functiondef('public.recovery_limits_view(uuid)'::regprocedure);
 IF md5(actual) IS DISTINCT FROM '62b2b12fd50dd90455689c8357b5042f' THEN RAISE EXCEPTION 'RECOVERY_LIMITS_VIEW_POSTCHECK_FAILED'; END IF;
END $patch$;

DO $patch$
DECLARE actual text;
BEGIN
 IF md5(pg_get_functiondef('public.enterprise_dashboard(uuid,boolean)'::regprocedure)) IS DISTINCT FROM 'bf786aa4270399078ad6fe1ebbaf34ed' THEN RAISE EXCEPTION 'ENTERPRISE_DASHBOARD_BASELINE_CHANGED'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public.enterprise_dashboard(p_account uuid, p_include_test boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare rows jsonb; begin if not public.enterprise_member(p_account) then raise exception 'Forbidden' using errcode='42501'; end if; select coalesce(jsonb_agg(jsonb_build_object('org_id',o.id,'name',o.name,'is_test',o.is_test,'location',l.name,'report',public.enterprise_report_summary(o.id),'recovered',(select coalesce(sum(rl.recovered_amount),0) from recovery_ledger rl where rl.org_id=o.id and rl.status <> 'superseded' and exists(select 1 from reports r where r.run_id=rl.run_id and r.org_id=o.id and r.published_at is not null and r.unpublished_at is null and r.hold_reason is null and public.run_hold_reason(r.run_id) is null))) order by o.name),'[]'::jsonb) into rows from enterprise_clients c join organizations o on o.id=c.org_id left join locations l on l.id=c.location_id and l.org_id=o.id where (c.group_id=p_account or c.partner_id=p_account) and (p_include_test or not coalesce(o.is_test,false)); return jsonb_build_object('clients',rows,'practices',jsonb_array_length(rows),'opportunity',(select sum((x#>>'{report,opportunity}')::numeric) from jsonb_array_elements(rows)x),'underpayments',(select sum((x#>>'{report,underpayments}')::numeric) from jsonb_array_elements(rows)x),'recovered',(select sum((x->>'recovered')::numeric) from jsonb_array_elements(rows)x)); end $function$;$definition$;
 actual:=pg_get_functiondef('public.enterprise_dashboard(uuid,boolean)'::regprocedure);
 IF md5(actual) IS DISTINCT FROM '663e9fdeb8af28df6f2772caafda27f0' THEN RAISE EXCEPTION 'ENTERPRISE_DASHBOARD_POSTCHECK_FAILED'; END IF;
END $patch$;

DO $patch$
DECLARE actual text;
BEGIN
 IF md5(pg_get_functiondef('public.recovery_update(uuid,text,text)'::regprocedure)) IS DISTINCT FROM '0cff412a47f4db175eb353e47716a0fe' THEN RAISE EXCEPTION 'RECOVERY_UPDATE_BASELINE_CHANGED'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public.recovery_update(p_line uuid, p_owner text, p_notes text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid;
begin
  select org_id into v_org from recovery_ledger where id = p_line for update;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  if exists(select 1 from recovery_ledger where id=p_line and status='superseded') then raise exception 'Superseded history is read-only'; end if;
  update recovery_ledger set owner = nullif(trim(left(p_owner, 120)), ''), notes = nullif(trim(left(p_notes, 2000)), ''), updated_at = now()
  where id = p_line;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'recovery_edit', 'recovery_ledger', p_line);
end $function$;$definition$;
 actual:=pg_get_functiondef('public.recovery_update(uuid,text,text)'::regprocedure);
 IF md5(actual) IS DISTINCT FROM '3f41e508f3d61044437b2e9077934ccb' THEN RAISE EXCEPTION 'RECOVERY_UPDATE_POSTCHECK_FAILED'; END IF;
END $patch$;

DO $patch$
DECLARE actual text;
BEGIN
 IF md5(pg_get_functiondef('public.recovery_sync_run(uuid)'::regprocedure)) IS DISTINCT FROM 'a09f01a1d6628d8bd8ddacff16330498' THEN RAISE EXCEPTION 'RECOVERY_SYNC_RUN_BASELINE_CHANGED'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public.recovery_sync_run(p_run uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid; n int := 0; k int; assessment record; old_row record; incoming_at timestamptz; assessment_key text;
begin
  select org_id into v_org from audit_runs where id = p_run;
  if v_org is null then return 0; end if;
  if auth.uid() is not null and not public.is_admin() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('recovery-sync:' || v_org::text,0));
  perform 1 from recovery_ledger where org_id=v_org and claim_line_id is null for update;

  insert into recovery_ledger (org_id, run_id, finding_id, claim_line_id, source_key, engine, category, kind, title,
    identified_amount, target_amount, baseline_paid, baseline_check_date)
  select v_org, p_run, f.id, cl.id, 'denial:' || cl.id, 'denials', coalesce(d.category, 'other'), 'denial',
    'Denied line ' || cl.cpt,
    round(e.exp * coalesce((f.evidence->>'overturn_rate')::numeric, 0.5), 2), round(e.exp, 2),
    coalesce(rm.paid, 0), rm.check_date
  from findings f
  cross join lateral jsonb_array_elements_text(coalesce(f.evidence->'line_ids', '[]'::jsonb)) li(id)
  join claim_lines cl on cl.id = li.id::uuid and cl.org_id = v_org
  join claims c on c.id = cl.claim_id
  left join denials d on d.claim_line_id = cl.id
  left join remits rm on rm.claim_line_id = cl.id
  cross join lateral (select line_expected_allowed(v_org, c.payer_id, cl.cpt, cl.units, cl.charge) exp) e
  where f.run_id = p_run and f.engine = 'denials' and f.category = 'recoverable' and coalesce(f.status, 'open') <> 'rejected'
    and coalesce(e.exp, 0) > 0
  on conflict (org_id, source_key) do nothing;
  get diagnostics k = row_count; n := n + k;

  insert into recovery_ledger (org_id, run_id, finding_id, claim_line_id, source_key, engine, category, kind, title,
    identified_amount, target_amount, baseline_paid, baseline_check_date)
  select v_org, p_run, f.id, cl.id, 'underpay:' || cl.id, 'underpayment', f.category, 'underpayment',
    'Underpaid line ' || cl.cpt,
    round((ld->>'e')::numeric - coalesce(rm.allowed, cl.allowed, 0), 2), round((ld->>'e')::numeric - coalesce(rm.allowed, cl.allowed, 0), 2),
    coalesce(rm.paid, 0), rm.check_date
  from findings f
  cross join lateral jsonb_array_elements(coalesce(f.evidence->'line_detail', '[]'::jsonb)) ld
  join claim_lines cl on cl.id = (ld->>'id')::uuid and cl.org_id = v_org
  left join remits rm on rm.claim_line_id = cl.id
  where f.run_id = p_run and f.engine = 'underpayment' and coalesce(f.status, 'open') <> 'rejected'
    and (ld->>'e')::numeric - coalesce(rm.allowed, cl.allowed, 0) > 0
  on conflict (org_id, source_key) do nothing;
  get diagnostics k = row_count; n := n + k;

  -- Assessment history retains its source key. A worked/declined identity blocks new duplicates.
  for assessment in
    select distinct on (f.engine,f.category,f.provider_id) f.*
    from findings f
    where f.run_id=p_run and coalesce(f.dollar_impact,0)>0 and coalesce(f.status,'open')<>'rejected'
      and ((f.engine='ar' and f.category='aged_ar' and f.provider_id is null)
        or (f.engine='ncci' and f.category='ptp_missing_modifier' and f.provider_id is not null))
    order by f.engine,f.category,f.provider_id,f.created_at desc,f.id
  loop
    select max(published_at) into incoming_at from reports
      where run_id=p_run and published_at is not null and unpublished_at is null;
    if incoming_at is null then continue; end if;
    assessment_key:='finding:' || p_run || ':' || assessment.engine || ':' || assessment.category || ':' || md5(assessment.title);
    -- A prior event or owner/note/payment is work, even when status was returned to Identified.
    if exists(select 1 from recovery_ledger l join findings old_f on old_f.id=l.finding_id
      where l.org_id=v_org and l.claim_line_id is null and l.engine=assessment.engine and l.category=assessment.category
        and old_f.provider_id is not distinct from assessment.provider_id and l.status<>'superseded'
        and (l.status<>'identified' or exists(select 1 from recovery_events e where e.ledger_id=l.id)
          or nullif(trim(l.owner),'') is not null or nullif(trim(l.notes),'') is not null
          or l.appeal_id is not null or coalesce(l.recovered_amount,0)<>0 or l.recovered_at is not null
          or coalesce(l.evidence,'{}'::jsonb)<>'{}'::jsonb or l.skip_reason is not null)) then continue; end if;
    -- Replaying an older audit must not displace a newer published assessment.
    if exists(select 1 from recovery_ledger l join findings old_f on old_f.id=l.finding_id
      where l.org_id=v_org and l.claim_line_id is null and l.engine=assessment.engine and l.category=assessment.category
        and old_f.provider_id is not distinct from assessment.provider_id and l.status<>'superseded'
        and l.source_key<>assessment_key
        and (select max(r.published_at) from reports r where r.run_id=l.run_id)>=incoming_at) then continue; end if;
    insert into recovery_ledger(org_id,run_id,finding_id,source_key,engine,category,kind,title,identified_amount)
      values(v_org,p_run,assessment.id,assessment_key,assessment.engine,assessment.category,'other',assessment.title,round(assessment.dollar_impact,2))
      on conflict(org_id,source_key) do nothing;
    get diagnostics k=row_count; n:=n+k;
    if not exists(select 1 from recovery_ledger where org_id=v_org and source_key=assessment_key and status='identified') then continue; end if;
    for old_row in select l.id from recovery_ledger l join findings old_f on old_f.id=l.finding_id
      where l.org_id=v_org and l.claim_line_id is null and l.engine=assessment.engine and l.category=assessment.category
        and old_f.provider_id is not distinct from assessment.provider_id and l.source_key<>assessment_key
        and l.status='identified' and l.kind='other' and l.appeal_id is null
        and nullif(trim(l.owner),'') is null and nullif(trim(l.notes),'') is null
        and coalesce(l.recovered_amount,0)=0 and l.recovered_at is null
        and coalesce(l.evidence,'{}'::jsonb)='{}'::jsonb and l.skip_reason is null
        and not exists(select 1 from recovery_events e where e.ledger_id=l.id)
        and (select max(r.published_at) from reports r where r.run_id=l.run_id)<incoming_at
      for update of l
    loop
      update recovery_ledger set status='superseded' where id=old_row.id;
      insert into audit_log(actor_id,org_id,action,entity,entity_id)
        values(auth.uid(),v_org,'recovery_assessment_superseded','recovery_ledger',old_row.id);
    end loop;
  end loop;
  return n;
end $function$;$definition$;
 actual:=pg_get_functiondef('public.recovery_sync_run(uuid)'::regprocedure);
 IF md5(actual) IS DISTINCT FROM '74389c7d827caf46bd23bb055ef75aa2' THEN RAISE EXCEPTION 'RECOVERY_SYNC_RUN_POSTCHECK_FAILED'; END IF;
END $patch$;
DO $mark$
DECLARE n integer;
BEGIN
 UPDATE public.recovery_ledger SET status='superseded'
 WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'
 AND id=ANY(ARRAY[
  '0688abcd-1329-400d-86d8-a184c4abe70d'::uuid,
  '224d9cae-e8dc-4b0f-856a-d5cc581e0ea9'::uuid,
  '26e5904b-a5c4-4fb9-9e3d-019771761ea3'::uuid,
  '34d5e9b3-4567-48bc-9d88-1b0126f32c56'::uuid,
  '3fca22a3-d1f5-401d-80df-7277f000f87e'::uuid,
  '4f7bf12f-d32e-477a-b7e0-44282c3239b2'::uuid,
  '51be89fe-b36a-4d6f-a8cb-799e454258c9'::uuid,
  '58a10512-012f-46e8-84a9-6a6a9bc16258'::uuid,
  '625f8731-6a79-462f-8470-00eeed992bb9'::uuid,
  '819a44a0-3326-492e-8c0f-92081143571e'::uuid,
  '8a6f527b-95cd-46c0-9bcc-40ba1805c9d1'::uuid,
  '9103d2e2-7883-49be-a997-2ddfab080c7f'::uuid,
  '9f2b8449-f630-4d1a-9af5-4ed37e809b43'::uuid,
  'b05f0e61-b5e1-4d1b-84e4-b60e6603428d'::uuid,
  'da810188-43a6-4842-835c-60caa275d922'::uuid
]) AND status='identified' AND claim_line_id IS NULL
 AND appeal_id IS NULL AND nullif(trim(owner),'') IS NULL AND nullif(trim(notes),'') IS NULL
 AND coalesce(recovered_amount,0)=0 AND recovered_at IS NULL AND coalesce(evidence,'{}'::jsonb)='{}'::jsonb AND skip_reason IS NULL
 AND NOT EXISTS(SELECT 1 FROM public.recovery_events e WHERE e.ledger_id=recovery_ledger.id);
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>15 THEN RAISE EXCEPTION 'EXACT_FIFTEEN_UNWORKED_ROWS_REQUIRED'; END IF;
 IF (SELECT md5(jsonb_agg(to_jsonb(l) ORDER BY id)::text) FROM public.recovery_ledger l WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd') IS DISTINCT FROM '466da7473709f82678bc326cdbae4557'
 THEN RAISE EXCEPTION 'UNEXPECTED_LEDGER_CHANGE'; END IF;
 INSERT INTO public.audit_log(actor_id,org_id,action,entity)
 VALUES(auth.uid(),'5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd','ledger_supersede_15_reviewed_assessments','recovery_ledger');
END $mark$;
COMMIT;
