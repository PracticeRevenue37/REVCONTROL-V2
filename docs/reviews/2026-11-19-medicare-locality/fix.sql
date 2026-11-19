-- REVIEW ONLY. Do not apply without a verified backup, isolated acceptance and separate SQL go.
-- Assert the observed engine source before replacing it. CREATE OR REPLACE preserves its ACL.
DO $$ BEGIN
  IF md5(pg_get_functiondef('public.engine_underpayment(uuid)'::regprocedure))
      <> 'e81bc9fe9f86636ecb57e634d482ce82' THEN
    RAISE EXCEPTION 'UNDERPAYMENT_DEFINITION_CHANGED';
  END IF;
END $$;

-- Store independently of the legacy year-only contract and national reference files.
CREATE TABLE public.medicare_locality_prices (
  locality text NOT NULL CHECK (locality ~ '^[0-9]{7}$' AND locality <> '0000000'),
  service_quarter date NOT NULL CHECK (service_quarter = date_trunc('quarter',service_quarter::timestamp)::date),
  cpt text NOT NULL CHECK (cpt ~ '^[A-Z0-9]{5}$'),
  modifier text NOT NULL DEFAULT '' CHECK (modifier ~ '^([A-Z0-9]{2})?$'),
  nonfacility_rate numeric(12,2) CHECK (nonfacility_rate >= 0),
  facility_rate numeric(12,2) CHECK (facility_rate >= 0),
  mpi text NOT NULL CHECK (mpi ~ '^[0-9]$'),
  release text NOT NULL CHECK (length(release) BETWEEN 1 AND 100),
  source text NOT NULL CHECK (source LIKE 'https://www.cms.gov/%'),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  PRIMARY KEY (locality,service_quarter,cpt,modifier),
  CHECK (nonfacility_rate IS NOT NULL OR facility_rate IS NOT NULL)
);
REVOKE ALL ON public.medicare_locality_prices FROM PUBLIC,anon,authenticated,sandbox_exec;
GRANT ALL ON public.medicare_locality_prices TO service_role;
ALTER TABLE public.medicare_locality_prices ENABLE ROW LEVEL SECURITY;

-- Only confirmed single-locality practices are eligible for this first release.
CREATE TABLE public.medicare_practice_localities (
  org_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  locality text NOT NULL CHECK (locality ~ '^[0-9]{7}$' AND locality <> '0000000'),
  crosswalk_release text NOT NULL CHECK (length(crosswalk_release) BETWEEN 1 AND 100),
  confirmed_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.medicare_practice_localities FROM PUBLIC,anon,authenticated,sandbox_exec;
GRANT ALL ON public.medicare_practice_localities TO service_role;
ALTER TABLE public.medicare_practice_localities ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.engine_underpayment(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  x record; r record; v_total numeric := 0; v_lines int := 0; v_no_contract jsonb; v_by_payer jsonb; v_by_cpt jsonb;
  v_locality_enabled boolean;
  v_minusd numeric := get_setting('underpay.min_usd', 2); v_minpct numeric := get_setting('underpay.min_pct', 3);
begin
  select * into x from _run_ctx(p_run);
  v_locality_enabled := coalesce(public.feature_enabled('medicare_locality_pricing',x.org),false);
  create temp table if not exists _up (line_id uuid, claim_id uuid, payer_id uuid, payer text, cpt text, modifiers text[],
                                       mpi text, rate numeric, units numeric, expected numeric, allowed numeric, cms_locality text,
                                       cms_release text) on commit drop;
  truncate _up;
  insert into _up
  select l.line_id, l.claim_id, l.payer_id, py.name, l.cpt, l.modifiers,
    case when fs.rate is null and cms.rate is not null then cms.mpi else
      (select m.mult_proc_indicator from ref_mpfs m where m.cpt = l.cpt and m.modifier is null order by m.year desc limit 1) end,
    coalesce(
      fs.rate,
      cms.rate,
      case when py.payer_type = 'medicare' then
        (select case when l.pos in ('19','21','22','23','24','26','31','34','51','52','53','56','61') then m.facility_rate
                     else m.nonfacility_rate end
           from ref_mpfs m where m.cpt = l.cpt and m.modifier is null order by m.year desc limit 1) end),
    l.units, null, l.allowed,
    case when fs.rate is null and cms.rate is not null then cms.locality end,
    case when fs.rate is null and cms.rate is not null then cms.release end
  from v_audit_lines l join payers py on py.id = l.payer_id
  left join lateral (
    select f.rate from fee_schedules f
    where f.org_id=x.org and f.payer_id=l.payer_id and f.cpt=l.cpt
      and (f.modifier is null or f.modifier=any(l.modifiers))
    order by f.modifier nulls last limit 1
  ) fs on true
  left join lateral (
    select r.locality, r.release, r.mpi,
      case when l.pos in ('19','21','22','23','24','26','31','34','51','52','53','56','61')
        then r.facility_rate else r.nonfacility_rate end rate
    from public.medicare_practice_localities m
    join public.medicare_locality_prices r on r.locality=m.locality
    where m.org_id=x.org and r.service_quarter=date_trunc('quarter',l.dos::timestamp)::date
      and r.cpt=l.cpt and r.modifier=''
      and py.payer_type='medicare' and fs.rate is null and v_locality_enabled
      and not exists (select 1 from payer_contracts pc
        where pc.org_id=x.org and pc.payer_id=l.payer_id and pc.active
          and l.dos>=pc.effective_from and (pc.effective_to is null or l.dos<=pc.effective_to))
  ) cms on true
  where l.org_id = x.org and l.dos between x.d_start and x.d_end and not l.denied and l.allowed > 0;
  update _up u set expected = u.rate * u.units * case when '51' = any(u.modifiers) or s.rn > 1 then 0.5 else 1 end
  from (select line_id, case when mpi = '2' then row_number() over (partition by claim_id, (mpi = '2')
                                                   order by rate * units desc nulls last) else 1 end rn from _up) s
  where s.line_id = u.line_id;
  perform public.contract_apply_underpayment(p_run);
  if v_locality_enabled then
    update public.contract_line_calculations t
      set trace=t.trace||jsonb_build_object('medicare_locality',u.cms_locality,'cms_release',u.cms_release)
      from _up u where t.run_id=p_run and t.line_id=u.line_id and t.contract_id is null
        and u.cms_locality is not null;
  end if;
  for r in
    select payer, cpt, count(*) n, sum(expected - allowed) var,
           jsonb_agg(jsonb_build_object('id', line_id, 'e', round(expected, 2))) lines
    from _up where expected is not null and expected - allowed > v_minusd and (expected - allowed) > expected * v_minpct / 100
    group by payer, cpt order by sum(expected - allowed) desc
  loop
    v_total := v_total + r.var; v_lines := v_lines + r.n;
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'underpayment', 'underpaid_cpt',
      format('%s underpaid %s on %s lines', r.payer, r.cpt, r.n),
      format('Paid $%s less than the contract/fee schedule in the audit period (annualized in the dollar figure). Add these to an appeal list.', round(r.var, 2)),
      'lost_revenue', 'medium', round(r.var * x.ann, 2),
      jsonb_build_object('rule', format('8.4 variance = expected - allowed; flag when > $%s and > %s%% (MPPR applied)', v_minusd, v_minpct),
                         'payer', r.payer, 'cpt', r.cpt, 'lines', r.n, 'period_variance_usd', round(r.var, 2), 'line_detail', r.lines));
  end loop;
  select coalesce(jsonb_agg(t order by t.usd desc), '[]') into v_by_payer from (
    select evidence->>'payer' payer, sum((evidence->>'lines')::int) lines, sum((evidence->>'period_variance_usd')::numeric) usd
    from findings where run_id = p_run and engine = 'underpayment' group by 1) t;
  select coalesce(jsonb_agg(t order by t.usd desc), '[]') into v_by_cpt from (
    select evidence->>'payer' payer, evidence->>'cpt' cpt, (evidence->>'lines')::int lines, (evidence->>'period_variance_usd')::numeric usd
    from findings where run_id = p_run and engine = 'underpayment' order by 4 desc limit 25) t;
  select coalesce(jsonb_agg(distinct payer), '[]') into v_no_contract from _up u
   join payers py on py.id = u.payer_id where u.rate is null and py.payer_type <> 'medicare';
  return jsonb_build_object('underpaid_lines', v_lines, 'period_variance_usd', round(v_total, 2),
    'annualized_usd', round(v_total * x.ann, 2), 'payers_without_contract', v_no_contract,
    'by_payer', v_by_payer, 'by_cpt', v_by_cpt,
    'note', 'Commercial payers without an uploaded fee schedule are not checked. Upload contracts to include them.');
end $function$;
