-- HISTORICAL / NOT SAFE TO APPLY: see README.md for stale guards and identity blockers.
-- UNAPPLIED. Review only. Needs confirmed backup time + "SQL go".
-- Part A (schema): canonical one-line-per-claim key + upsert in recovery_sync_run.
-- Part B (data, Summit TEST only): snapshot current live state, empty ledger, rebuild from latest published run.
-- Part C (test): republish adds 0 lines (rolled back).
-- Amount formulas are copied unchanged from the live function; only the key and conflict handling change.

-- ===== Part A: migration =====
CREATE OR REPLACE FUNCTION public.recovery_canonical_key(p_kind text, p_engine text, p_category text, p_title text, p_claim text, p_line int)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT CASE p_kind
    WHEN 'denial' THEN 'denial:' || p_claim || ':' || p_line
    WHEN 'underpayment' THEN 'underpay:' || p_claim || ':' || p_line
    -- titles carry changing counts after ':' (e.g. "Dr Bob Lee: 69 code pairs"); key on the part before it
    ELSE p_engine || ':' || p_category || ':' || lower(trim(split_part(p_title, ':', 1))) END $$;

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
  order by sk, cl.id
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
  order by sk, cl.id
  on conflict (org_id, source_key) do update set run_id = excluded.run_id, finding_id = excluded.finding_id,
    claim_line_id = excluded.claim_line_id, category = excluded.category, title = excluded.title,
    identified_amount = excluded.identified_amount, target_amount = excluded.target_amount,
    baseline_paid = excluded.baseline_paid, baseline_check_date = excluded.baseline_check_date, updated_at = now()
    where t.status = 'identified';
  get diagnostics k = row_count; n := n + k;

  insert into recovery_ledger as t (org_id, run_id, finding_id, source_key, engine, category, kind, title, identified_amount)
  select distinct on (sk) v_org, p_run, f.id, sk, f.engine, f.category, 'other', f.title, round(f.dollar_impact, 2)
  from findings f
  cross join lateral (select recovery_canonical_key('other', f.engine, f.category, f.title, null, null) sk) s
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
-- Snapshot table (the 20261110 archive only allows its original 820 rows, so a second table is needed):
CREATE TABLE public.summit_ledger_reset_snapshot (
  reset_id uuid NOT NULL,
  org_id uuid NOT NULL CHECK (org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'),
  source_kind text NOT NULL CHECK (source_kind IN ('ledger','recovery_event')),
  source_id text NOT NULL, snapshot jsonb NOT NULL, archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reset_id, source_kind, source_id));
GRANT ALL ON public.summit_ledger_reset_snapshot TO service_role;
ALTER TABLE public.summit_ledger_reset_snapshot ENABLE ROW LEVEL SECURITY;  -- no client policies: server only

-- ===== Part B: Summit TEST data step (run_sql, one transaction) =====
-- Guards match CURRENT live state: 817 lines / $46,534.75 / 4 events (ids 18,19,20,21).
BEGIN;
LOCK TABLE public.recovery_ledger, public.recovery_events IN SHARE ROW EXCLUSIVE MODE;
-- Set app.summit_reset_id to a newly generated UUID for this snapshot in this transaction.
SELECT set_config('app.summit_reset_id',gen_random_uuid()::text,true);
DO $$ DECLARE o uuid := '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'; BEGIN
  IF NOT EXISTS (SELECT 1 FROM organizations WHERE id = o AND is_test) THEN RAISE EXCEPTION 'NOT_TEST_ORG'; END IF;
  IF (SELECT count(*) FROM recovery_ledger WHERE org_id = o) <> 817
     OR (SELECT sum(identified_amount) FROM recovery_ledger WHERE org_id = o) <> 46534.75
     OR (SELECT array_agg(id ORDER BY id) FROM recovery_events WHERE org_id = o) <> ARRAY[18,19,20,21]::bigint[]
  THEN RAISE EXCEPTION 'SUMMIT_LIVE_STATE_CHANGED'; END IF;
END $$;
-- Snapshot into the new table; the original 820-row archive is untouched
INSERT INTO public.summit_ledger_reset_snapshot (reset_id, org_id, source_kind, source_id, snapshot)
  SELECT current_setting('app.summit_reset_id')::uuid,org_id, 'ledger', id::text, to_jsonb(l) FROM public.recovery_ledger l WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
INSERT INTO public.summit_ledger_reset_snapshot (reset_id, org_id, source_kind, source_id, snapshot)
  SELECT current_setting('app.summit_reset_id')::uuid,org_id, 'recovery_event', id::text, to_jsonb(e) FROM public.recovery_events e WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
SELECT current_setting('app.summit_reset_id') AS save_this_reset_id_for_undo;
DELETE FROM public.recovery_events WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
DELETE FROM public.recovery_ledger WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
SELECT public.recovery_sync_run('0f97dcc0-5cfe-46bc-bf2c-06de8bb5227a');  -- run behind the latest published Summit report (6 Nov)
INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id)
  VALUES (null, '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd', 'summit_ledger_reset_rebuild', 'recovery_ledger', null);
COMMIT;

-- ===== Part C: republish test (always rolled back) =====
BEGIN;
CREATE TEMP TABLE before_cnt AS SELECT count(*) n, sum(identified_amount) a FROM recovery_ledger WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
SELECT public.recovery_sync_run('0f97dcc0-5cfe-46bc-bf2c-06de8bb5227a');
SELECT public.recovery_sync_run('a23b2346-c723-49d8-9dce-9e23a576b8a2');  -- run behind the 4 Nov published report, must also add 0 lines
SELECT b.n before_lines, (SELECT count(*) FROM recovery_ledger WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd') after_lines,
       CASE WHEN b.n = (SELECT count(*) FROM recovery_ledger WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd') THEN 'PASS' ELSE 'FAIL' END
FROM before_cnt b;
ROLLBACK;
