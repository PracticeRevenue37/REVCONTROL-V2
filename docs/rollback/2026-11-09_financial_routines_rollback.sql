-- Exact hosted definitions and effective ACLs, captured read-only 2026-11-09.
-- REVIEW ONLY. Restores unsafe legacy behavior; separate rollback approval required.


CREATE OR REPLACE FUNCTION public._recovery_stats(p_orgs uuid[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with l as (select * from recovery_ledger where org_id = any(p_orgs))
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
$function$;

REVOKE ALL ON FUNCTION public._recovery_stats(uuid[]) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public._recovery_stats(uuid[]) TO service_role;

CREATE OR REPLACE FUNCTION public.bind_upload_content(p_file uuid, p_hash text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE f public.files; existing uuid;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
 IF p_hash !~ '^[0-9a-f]{64}$' OR p_hash IS NULL THEN RAISE EXCEPTION 'Invalid content hash'; END IF;
 SELECT * INTO f FROM public.files WHERE id=p_file;
 IF NOT FOUND THEN RAISE EXCEPTION 'File not found'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(f.org_id::text || p_hash,0));
 SELECT id INTO existing FROM public.files WHERE org_id=f.org_id AND id<>p_file AND content_sha256=p_hash AND status IN ('uploaded','quarantined','parsing','parsed','needs_mapping') ORDER BY created_at,id LIMIT 1;
 IF existing IS NOT NULL THEN RETURN existing; END IF;
 UPDATE public.files SET content_sha256=p_hash WHERE id=p_file;
 RETURN p_file;
END $function$;

REVOKE ALL ON FUNCTION public.bind_upload_content(uuid,text) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.bind_upload_content(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.delete_file(p_file_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare f record;
begin PERFORM public.security_require_step_up();
  select * into f from files where id = p_file_id;
  if f is null or not public.is_practice_user(f.org_id) then raise exception 'File not found'; end if;
  if not (public.is_org_owner(f.org_id) or public.is_admin()) then
    raise exception 'Only the practice owner can delete files';
  end if;
  create temp table if not exists _del_lines (id uuid) on commit drop;
  truncate _del_lines;
  insert into _del_lines select cl.id from claim_lines cl join claims c on c.id = cl.claim_id
   where c.source_file_id = p_file_id
     and not exists (select 1 from sample_encounters s where s.claim_id = c.id);
  if f.detected_type in ('payment_detail', '835') then
    delete from denials where claim_line_id in (select r.claim_line_id from remits r where r.source_file_id = p_file_id);
    update claim_lines set allowed = null, paid = null, carc = null, rarc = null
     where id in (select r.claim_line_id from remits r where r.source_file_id = p_file_id);
  end if;
  delete from denials where claim_line_id in (select id from _del_lines) or source_file_id = p_file_id;
  delete from ar_snapshots where source_file_id = p_file_id;
  delete from fee_schedules where source_file_id = p_file_id;
  delete from staff_roster where source_file_id = p_file_id;
  delete from remits where source_file_id = p_file_id or claim_line_id in (select id from _del_lines);
  update findings set claim_line_id = null where claim_line_id in (select id from _del_lines);
  delete from claims where source_file_id = p_file_id and not exists
    (select 1 from sample_encounters s where s.claim_id = claims.id);
  delete from cpt_frequency where source_file_id = p_file_id;
  delete from files where id = p_file_id or parent_file_id = p_file_id;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'delete_file', 'files', p_file_id);
  return f.storage_path;
end $function$;

REVOKE ALL ON FUNCTION public.delete_file(uuid) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.delete_file(uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.delete_file(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.purge_org_phi(p_org uuid, p_reason text)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_paths text[];
begin
  select coalesce(array_agg(storage_path), '{}') into v_paths from files where org_id = p_org;
  update findings set claim_line_id = null, sample_encounter_id = null where org_id = p_org;
  delete from chart_notes where org_id = p_org;
  delete from ai_reviews where org_id = p_org;
  delete from sample_encounters where org_id = p_org;
  delete from denials where org_id = p_org;
  delete from remits where org_id = p_org;
  delete from claim_lines where org_id = p_org;
  delete from claims where org_id = p_org;
  delete from cpt_frequency where org_id = p_org;
  delete from ar_snapshots where org_id = p_org;
  delete from staff_roster where org_id = p_org;
  delete from files where org_id = p_org;
  update organizations set phi_purged_at = now() where id = p_org;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (null, p_org, 'purge_phi:' || p_reason, 'organizations', p_org);
  return v_paths;
end $function$;

REVOKE ALL ON FUNCTION public.purge_org_phi(uuid,text) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.purge_org_phi(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.recovery_list(p_org uuid)
 RETURNS TABLE(id uuid, status text, kind text, engine text, category text, title text, claim_ref text, cpt text, payer text, identified_amount numeric, target_amount numeric, recovered_amount numeric, identified_at date, recovered_at date, check_number text, payment_date date, evidence_source text, owner text, notes text, run_id uuid, updated_at timestamp with time zone, won_amount numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return query
  select l.id, l.status, l.kind, l.engine, l.category, l.title,
    case when c.claim_number is null then null else '••' || right(c.claim_number, 4) end, cl.cpt, py.name,
    l.identified_amount, l.target_amount, l.recovered_amount, l.identified_at, l.recovered_at,
    l.evidence->>'check_number', (l.evidence->>'payment_date')::date, l.evidence->>'source', l.owner, l.notes, l.run_id, l.updated_at,
    (l.evidence->>'won_amount')::numeric
  from recovery_ledger l
  left join claim_lines cl on cl.id = l.claim_line_id
  left join claims c on c.id = cl.claim_id
  left join payers py on py.id = c.payer_id
  where l.org_id = p_org
  order by case l.status when 'won_awaiting_payment' then 0 when 'in_progress' then 0 when 'identified' then 1 else 2 end, l.identified_amount desc;
end $function$;

REVOKE ALL ON FUNCTION public.recovery_list(uuid) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.recovery_list(uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.recovery_list(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.recovery_reconciliation(p_org uuid)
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
       l as (select * from recovery_ledger where org_id = p_org and run_id = v_run)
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
    'ledger_other_runs', (select coalesce(sum(identified_amount), 0) from recovery_ledger where org_id = p_org and run_id is distinct from v_run))
  into v_res;
  return v_res;
end $function$;

REVOKE ALL ON FUNCTION public.recovery_reconciliation(uuid) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.recovery_reconciliation(uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.recovery_reconciliation(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.recovery_summary(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return public._recovery_stats(array[p_org]) || jsonb_build_object('practice', (select name from organizations where id = p_org));
end $function$;

REVOKE ALL ON FUNCTION public.recovery_summary(uuid) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.recovery_summary(uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.recovery_summary(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.recovery_sync_run(p_run uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid; n int := 0; k int;
begin
  select org_id into v_org from audit_runs where id = p_run;
  if v_org is null then return 0; end if;
  if auth.uid() is not null and not public.is_admin() then raise exception 'Not allowed'; end if;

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

  insert into recovery_ledger (org_id, run_id, finding_id, source_key, engine, category, kind, title, identified_amount)
  select v_org, p_run, f.id, 'finding:' || p_run || ':' || f.engine || ':' || f.category || ':' || md5(f.title),
    f.engine, f.category, 'other', f.title, round(f.dollar_impact, 2)
  from findings f
  where f.run_id = p_run and coalesce(f.dollar_impact, 0) > 0 and coalesce(f.status, 'open') <> 'rejected'
    and ((f.engine = 'ar' and f.category = 'aged_ar') or (f.engine = 'ncci' and f.category = 'ptp_missing_modifier'))
  on conflict (org_id, source_key) do nothing;
  get diagnostics k = row_count; n := n + k;
  return n;
end $function$;

REVOKE ALL ON FUNCTION public.recovery_sync_run(uuid) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.recovery_sync_run(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.replace_uploaded_files(p_new uuid, p_old uuid[])
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n record; o uuid; paths text[] := '{}';
begin
  select * into n from files where id = p_new;
  if n is null or not public.is_practice_user(n.org_id) then raise exception 'File not found'; end if;
  if n.status <> 'parsed' or coalesce((n.error->>'error_count')::int, 0) > 0 or n.error ? 'practice_mismatch' and (n.error->>'practice_mismatch') not in ('false','null')
     or jsonb_array_length(coalesce(n.error->'unmatched_providers', '[]'::jsonb)) > 0 then
    raise exception 'The replacement needs attention. Your previous file was kept.';
  end if;
  if p_old is null or cardinality(p_old) = 0 then raise exception 'Nothing to replace'; end if;
  foreach o in array p_old loop
    if o = p_new or not exists (select 1 from files where id = o and org_id = n.org_id) then raise exception 'File not found'; end if;
    paths := paths || public.delete_file(o);
  end loop;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), n.org_id, 'upload_replaced', 'files', p_new);
  return paths;
end $function$;

REVOKE ALL ON FUNCTION public.replace_uploaded_files(uuid,uuid[]) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.replace_uploaded_files(uuid,uuid[]) TO authenticated;

GRANT EXECUTE ON FUNCTION public.replace_uploaded_files(uuid,uuid[]) TO service_role;

CREATE OR REPLACE FUNCTION public.retention_due()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT o.id FROM organizations o WHERE NOT coalesce(o.is_internal,false) AND EXISTS(SELECT 1 FROM files f WHERE f.org_id=o.id) AND (SELECT max(r.published_at) FROM reports r WHERE r.org_id=o.id)<now()-make_interval(days=>get_setting('retention.days_after_release',180)::int) $function$;

REVOKE ALL ON FUNCTION public.retention_due() FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.retention_due() TO service_role;

CREATE OR REPLACE FUNCTION public.retention_redact_reports(p_org uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed'; END IF; UPDATE public.reports SET payload=jsonb_build_object('totals',public.retention_numeric_totals(payload->'totals')||jsonb_build_object('headline_usd',CASE WHEN jsonb_typeof(payload#>'{headline,usd}')='number' THEN payload#>'{headline,usd}' ELSE 'null'::jsonb END),'retention_purged',true),pdf_path=null WHERE org_id=p_org; UPDATE public.findings SET detail=null,evidence='{}'::jsonb,title='Retained audit finding',fix_recommendation=null WHERE org_id=p_org; UPDATE public.audit_runs SET totals=public.retention_numeric_totals(totals) WHERE org_id=p_org; INSERT INTO public.audit_log(org_id,action,entity,entity_id) VALUES(p_org,'retention_reports_deidentified','organizations',p_org); END $function$;

REVOKE ALL ON FUNCTION public.retention_redact_reports(uuid) FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.retention_redact_reports(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.scrub_due_files()
 RETURNS TABLE(id uuid, org_id uuid, storage_path text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT f.id,f.org_id,f.storage_path FROM files f WHERE intake_purpose='pre_submission' AND f.created_at<now()-make_interval(days=>get_setting('retention.days_after_release',180)::integer) LIMIT 100 $function$;

REVOKE ALL ON FUNCTION public.scrub_due_files() FROM PUBLIC,anon,authenticated,service_role;

GRANT EXECUTE ON FUNCTION public.scrub_due_files() TO service_role;
