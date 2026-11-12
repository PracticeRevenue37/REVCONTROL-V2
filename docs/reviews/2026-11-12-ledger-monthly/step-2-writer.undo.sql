-- REVIEW ONLY. Live definition/ACL capture 12 Nov 2026 ~09:25 UTC. Recapture before execution.

-- recovery_sync_run: a09f01a1d6628d8bd8ddacff16330498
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
ALTER FUNCTION public.recovery_sync_run(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.recovery_sync_run(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.recovery_sync_run(uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.recovery_sync_run(uuid) TO service_role;


-- REVIEW ONLY. This helper did not exist at capture. Undo retires it without touching data.
REVOKE ALL ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) IS 'DEPRECATED after rollback; no callers';
-- Before any sync change, recapture recovery_sync_run; restore exact live body/ACL on rollback.
-- Existing baseline is docs/reviews/2026-11-12-status/ledger-live-definition-undo.sql.
-- No merge/reset SQL claimed complete; preserve six events and provenance before integrating.

REVOKE ALL ON FUNCTION public.recovery_canonical_key(text,text,text,text,text,integer) FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON FUNCTION public.recovery_canonical_key(text,text,text,text,text,integer) IS 'DEPRECATED after rollback; no callers';
-- Snapshot table retained server-only. Do not delete historical snapshots or audit log.
-- This function restore matches current catalog MD5 a09f01a1d6628d8bd8ddacff16330498.
-- RECATURE definition/ACL immediately before any application; no data restore performed here.
