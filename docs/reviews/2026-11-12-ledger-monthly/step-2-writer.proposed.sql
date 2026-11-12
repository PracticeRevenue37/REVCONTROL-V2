-- REVIEW ONLY / NOT APPLIED. No migration number allocated. Requires isolated acceptance.
-- Amount expressions and eligible categories retained from the saved restricted writer.
-- Deterministic tie-breaking is NOT proof that overlapping source evidence agrees.
CREATE OR REPLACE FUNCTION public.recovery_canonical_key(p_kind text, p_engine text, p_category text, p_title text, p_claim text, p_line int)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
BEGIN
 IF p_kind NOT IN ('denial','underpayment') OR nullif(btrim(p_claim),'') IS NULL OR p_line IS NULL THEN
  RAISE EXCEPTION 'RECOVERY_IDENTITY_REQUIRED';
 END IF;
 RETURN jsonb_build_array(p_claim,p_line,p_kind)::text;
END $$;
REVOKE ALL ON FUNCTION public.recovery_canonical_key(text,text,text,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.recovery_canonical_key(text,text,text,text,text,integer) TO service_role;

-- REVIEW ONLY. Connected only within this proposed writer, NOT installed.
-- Aged A/R is practice-wide (verified engine_ar), not an unidentified provider.
CREATE OR REPLACE FUNCTION public.recovery_non_line_identity(p_org uuid,p_engine text,p_category text,p_provider uuid,p_npi text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
BEGIN
 IF p_org IS NULL THEN RAISE EXCEPTION 'RECOVERY_IDENTITY_REQUIRED'; END IF;
 IF p_engine='ar' AND p_category='aged_ar' THEN
  IF p_provider IS NOT NULL THEN RAISE EXCEPTION 'RECOVERY_SCOPE_MISMATCH'; END IF;
  RETURN jsonb_build_array(p_org,p_engine,p_category,'practice-wide')::text;
 END IF;
 IF p_provider IS NULL THEN RAISE EXCEPTION 'RECOVERY_PROVIDER_IDENTITY_REQUIRED'; END IF;
 -- A missing NPI uses stable provider row ID, never name matching across reimports.
 -- Even present NPI does not merge two provider rows without separately approved mapping.
 RETURN jsonb_build_array(p_org,p_engine,p_category,'provider',p_provider)::text;
END $$;
REVOKE ALL ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) TO service_role;
-- p_npi reserved for validation/mapping review, not identity guessing. No production invocation.

CREATE OR REPLACE FUNCTION public.recovery_sync_run(p_run uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare v_org uuid; n int := 0; k int;
begin
  select org_id into v_org from audit_runs where id = p_run;
  if v_org is null then return 0; end if;
  if auth.uid() is not null and not public.is_admin() then raise exception 'Not allowed'; end if;

  insert into recovery_ledger as t (org_id, run_id, finding_id, claim_line_id, source_key, engine, category, kind, title,
    identified_amount, target_amount, baseline_paid, baseline_check_date)
  select distinct on (sk) v_org, p_run, f.id, cl.id, sk, 'denials', coalesce(d.category, 'other'), 'denial',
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
  cross join lateral (select recovery_canonical_key('denial', null, null, null, c.claim_number, cl.line_no) sk) s
  where f.run_id = p_run and f.engine = 'denials' and f.category = 'recoverable' and coalesce(f.status, 'open') <> 'rejected'
    and coalesce(e.exp, 0) > 0
  order by sk, cl.id, f.id, rm.check_date desc nulls last, rm.id
  on conflict (org_id, source_key) do update set run_id = excluded.run_id, finding_id = excluded.finding_id,
    claim_line_id = excluded.claim_line_id, category = excluded.category, title = excluded.title,
    identified_amount = excluded.identified_amount, target_amount = excluded.target_amount,
    baseline_paid = excluded.baseline_paid, baseline_check_date = excluded.baseline_check_date, updated_at = now()
    where t.status = 'identified';  -- worked lines (in progress, recovered, written off, not pursued) are never overwritten
  get diagnostics k = row_count; n := n + k;

  insert into recovery_ledger as t (org_id, run_id, finding_id, claim_line_id, source_key, engine, category, kind, title,
    identified_amount, target_amount, baseline_paid, baseline_check_date)
  select distinct on (sk) v_org, p_run, f.id, cl.id, sk, 'underpayment', f.category, 'underpayment',
    'Underpaid line ' || cl.cpt,
    round((ld->>'e')::numeric - coalesce(rm.allowed, cl.allowed, 0), 2), round((ld->>'e')::numeric - coalesce(rm.allowed, cl.allowed, 0), 2),
    coalesce(rm.paid, 0), rm.check_date
  from findings f
  cross join lateral jsonb_array_elements(coalesce(f.evidence->'line_detail', '[]'::jsonb)) ld
  join claim_lines cl on cl.id = (ld->>'id')::uuid and cl.org_id = v_org
  join claims c on c.id = cl.claim_id
  left join remits rm on rm.claim_line_id = cl.id
  cross join lateral (select recovery_canonical_key('underpayment', null, null, null, c.claim_number, cl.line_no) sk) s
  where f.run_id = p_run and f.engine = 'underpayment' and coalesce(f.status, 'open') <> 'rejected'
    and (ld->>'e')::numeric - coalesce(rm.allowed, cl.allowed, 0) > 0
  order by sk, cl.id, f.id, rm.check_date desc nulls last, rm.id
  on conflict (org_id, source_key) do update set run_id = excluded.run_id, finding_id = excluded.finding_id,
    claim_line_id = excluded.claim_line_id, category = excluded.category, title = excluded.title,
    identified_amount = excluded.identified_amount, target_amount = excluded.target_amount,
    baseline_paid = excluded.baseline_paid, baseline_check_date = excluded.baseline_check_date, updated_at = now()
    where t.status = 'identified';
  get diagnostics k = row_count; n := n + k;

  insert into recovery_ledger as t (org_id, run_id, finding_id, source_key, engine, category, kind, title, identified_amount)
  select distinct on (sk) v_org, p_run, f.id, sk, f.engine, f.category, 'other', f.title, round(f.dollar_impact, 2)
  from findings f
  cross join lateral (select recovery_non_line_identity(v_org, f.engine, f.category, f.provider_id, null::text) sk) s
  where f.run_id = p_run and coalesce(f.dollar_impact, 0) > 0 and coalesce(f.status, 'open') <> 'rejected'
    and ((f.engine = 'ar' and f.category = 'aged_ar') or (f.engine = 'ncci' and f.category = 'ptp_missing_modifier'))
  order by sk, f.id
  on conflict (org_id, source_key) do update set run_id = excluded.run_id, finding_id = excluded.finding_id,
    title = excluded.title, identified_amount = excluded.identified_amount, updated_at = now()
    where t.status = 'identified';
  get diagnostics k = row_count; n := n + k;
  return n;  -- inserted + refreshed lines (not "new lines"); the republish test counts rows instead
end $function$;
-- Existing UNIQUE (org_id, source_key) is the key; no new index needed. Only Summit has ledger rows today (0 elsewhere).
REVOKE ALL ON FUNCTION public.recovery_sync_run(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.recovery_sync_run(uuid) TO service_role;
-- Snapshot table (the 20261110 archive only allows its original 820 rows, so a second table is needed):
CREATE TABLE public.summit_ledger_reset_snapshot (
  reset_id uuid NOT NULL,
  org_id uuid NOT NULL CHECK (org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'),
  source_kind text NOT NULL CHECK (source_kind IN ('ledger','recovery_event')),
  source_id text NOT NULL, snapshot jsonb NOT NULL, archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reset_id, source_kind, source_id));
REVOKE ALL ON public.summit_ledger_reset_snapshot FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.summit_ledger_reset_snapshot TO service_role;
ALTER TABLE public.summit_ledger_reset_snapshot ENABLE ROW LEVEL SECURITY;  -- no client policies: server only

