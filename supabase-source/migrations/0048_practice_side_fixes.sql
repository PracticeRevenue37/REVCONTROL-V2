-- Practice-side live-testing fixes. No audit engine SQL or dollar math is changed.

-- 1. Row rules on monthly figures, alerts and the recovery ledger call can_manage_actions(); signed-in users
--    could not run it, so every read failed with "permission denied". It only answers yes/no for the caller.
grant execute on function public.can_manage_actions(uuid) to authenticated;

-- 2. Practice users can never read a report version that was not published, nor raw exclusion matches
--    or "under review" exclusion findings (they see the report's own "Under review" wording only).
create policy reports_practice_published_only on public.reports as restrictive for select to authenticated
  using (not public.is_practice_user(org_id) or published_at is not null);
create policy exclusion_checks_staff_only on public.exclusion_checks as restrictive for select to authenticated
  using (not public.is_practice_user(org_id));
create policy findings_hide_pending_exclusion on public.findings as restrictive for select to authenticated
  using (not public.is_practice_user(org_id) or not (engine = 'exclusion' and category = 'pending_review'));

-- 3. Recovery ledger holds only money that can come back: recoverable denial lines, underpaid lines,
--    aged A/R and correctable bundling (NCCI missing-modifier) findings. Preventable future denials
--    (prevention savings, shown in Trends) and timely-filing write-offs are no longer added.
create or replace function public.recovery_sync_run(p_run uuid)
returns integer language plpgsql security definer set search_path = public as $$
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
end $$;

-- One-line reconciliation of the ledger with the latest published report.
create or replace function public.recovery_reconciliation(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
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
end $$;
revoke all on function public.recovery_reconciliation(uuid) from public, anon;
grant execute on function public.recovery_reconciliation(uuid) to authenticated, service_role;
