-- 0022: Audiology / hearing-aid specialty rules pack (PRD 8.12). Rules run in SQL, no AI.
-- Adds new rule types to engine_specialty (existing dermatology rule types are unchanged),
-- the audiology rules, and an editable benefit-cap setting (Admin > Engine settings).
-- Rules must be validated by the coding lead before launch.

-- Editable plan caps: plan_match is a case-insensitive pattern on the payer name.
insert into engine_settings (key, value, description) values
  ('specialty.audiology.benefit_caps',
   '[{"label":"BCBS FEP","plan_match":"fep|federal employee","cap_usd":2500,"years":5}]'::jsonb,
   'Hearing-aid benefit caps per plan: label, plan_match (payer name pattern), cap_usd per member, years in the window')
on conflict (key) do nothing;

CREATE OR REPLACE FUNCTION public.engine_specialty(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  x record; v_spec text; s record; d jsonb; v_n int; v_usd numeric; v_out jsonb := '{}'; a text[]; b text[]; m text[]; v_scope text;
  v_caps jsonb; v_pairs text[];
begin
  select * into x from _run_ctx(p_run);
  select coalesce(lower(specialty), 'dermatology') into v_spec from organizations where id = x.org;
  if not exists (select 1 from specialty_rules where active and v_spec like specialty || '%') then
    return jsonb_build_object('skipped', 'No rules pack for this specialty yet');
  end if;
  for s in select * from specialty_rules where active and v_spec like specialty || '%' order by rule_key loop
    d := s.definition; v_n := 0; v_usd := 0;
    a := array(select jsonb_array_elements_text(coalesce(d->'a', d->'codes')));
    b := array(select jsonb_array_elements_text(coalesce(d->'b', '[]')));
    m := array(select jsonb_array_elements_text(coalesce(d->'modifiers', '[]')));
    v_scope := coalesce(d->>'scope', 'patient_dos');
    if d->>'type' = 'max_per_encounter' then
      select count(*) into v_n from (select claim_id from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
        and cpt = any(a) group by claim_id having count(*) > (d->>'max')::int) t;
    elsif d->>'type' in ('not_together', 'together_without_modifier') then
      -- audiology bundling: when the NCCI PTP table has pairs for these codes, use only those pairs
      if coalesce((d->>'use_ncci')::boolean, false) then
        v_pairs := array(select distinct case when e.col1 = any(a) then e.col2 else e.col1 end from ref_ncci_ptp e
          where (e.col1 = any(a) and e.col2 = any(b)) or (e.col2 = any(a) and e.col1 = any(b)));
        if cardinality(v_pairs) > 0 then b := v_pairs; end if;
      end if;
      select count(*) into v_n from (
        select 1 from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end and (cpt = any(a) or cpt = any(b))
        group by case when v_scope = 'claim' then claim_id::text else patient_hash || dos::text ||
                   case when v_scope = 'patient_dos_provider' then coalesce(provider_id::text, '') else '' end end
        having bool_or(cpt = any(a)) and bool_or(cpt = any(b))
           and (d->>'type' = 'not_together' or not bool_or(cpt = any(b) and modifiers && m))) t;
    elsif d->>'type' = 'units_max' then
      select count(*) into v_n from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
        and cpt = any(a) and units > (d->>'max')::numeric;
    elsif d->>'type' = 'dx_only' then
      select count(*) into v_n from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
        and cpt = any(a) and cardinality(icd10) > 0 and payer_type is distinct from 'self_pay'
        and icd10 <@ array(select jsonb_array_elements_text(d->'only_dx'));
    elsif d->>'type' = 'requires_modifier' then
      select count(*) into v_n from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
        and cpt = any(a) and not (modifiers && m);
    elsif d->>'type' = 'flag_codes' then
      select count(*) into v_n from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end and cpt = any(a);

    -- ---------------- audiology rule types (codes may use LIKE patterns, e.g. V5%)
    elsif d->>'type' = 'payer_codes_without_modifier' then
      -- e.g. hearing aids billed to Medicare without GY (statutorily excluded)
      select count(*), coalesce(sum(charge), 0) into v_n, v_usd from v_audit_lines
        where org_id = x.org and dos between x.d_start and x.d_end and cpt like any(a)
          and payer_type = d->>'payer_type' and not (coalesce(modifiers, '{}') && m);
    elsif d->>'type' = 'modifier_without_secondary' then
      -- e.g. GY used on Medicare hearing-aid lines when the patient has no other payer on file
      select count(*) into v_n from v_audit_lines l
        where l.org_id = x.org and l.dos between x.d_start and x.d_end and l.cpt like any(a)
          and l.payer_type = d->>'payer_type' and coalesce(l.modifiers, '{}') && m
          and not exists (select 1 from v_audit_lines o where o.org_id = x.org and o.patient_hash = l.patient_hash
                          and o.payer_type is distinct from d->>'payer_type');
    elsif d->>'type' = 'denied_carc' then
      select count(*), coalesce(sum(coalesce(denied_amount, charge)), 0) into v_n, v_usd from v_audit_lines
        where org_id = x.org and dos between x.d_start and x.d_end and cpt like any(a)
          and denied and denial_carc = any(array(select jsonb_array_elements_text(d->'carcs')));
    elsif d->>'type' = 'benefit_cap' then
      v_caps := coalesce(get_setting_json(d->>'setting', '[]'::jsonb), '[]'::jsonb);
      select count(*), coalesce(sum(total - cap), 0) into v_n, v_usd from (
        select l.patient_hash, py.id, c.cap, sum(l.charge) total
        from v_audit_lines l join payers py on py.id = l.payer_id
        cross join lateral (select (j->>'cap_usd')::numeric cap, coalesce((j->>'years')::int, 1) yrs
                            from jsonb_array_elements(v_caps) j where py.name ~* (j->>'plan_match') limit 1) c
        where l.org_id = x.org and l.cpt like any(a) and l.dos <= x.d_end
          and l.dos > (x.d_end - make_interval(years => c.yrs))::date
        group by l.patient_hash, py.id, c.cap having sum(l.charge) > c.cap) t;
    elsif d->>'type' = 'filing_limit' then
      select count(*), coalesce(sum(charge), 0) into v_n, v_usd from v_audit_lines
        where org_id = x.org and dos between x.d_start and x.d_end and cpt like any(a) and claim_created is not null
          and (claim_created - dos) > get_setting('hygiene.filing_limit_days.' || coalesce(payer_type, 'other'), 90);
    elsif d->>'type' = 'paid_not_posted' then
      -- 835 payments on claims older than the 120+ bucket while the payer's latest A/R aging still carries
      -- at least that much in 120+ (A/R aging is payer-level, so this is flagged for review, no dollar estimate)
      select count(*) into v_n from (
        select l.payer_id, sum(l.charge) chg
        from v_audit_lines l
        join lateral (select s2.as_of, s2.balance from ar_snapshots s2 where s2.org_id = x.org and s2.payer_id = l.payer_id
                      and s2.bucket = '120+' order by s2.as_of desc limit 1) ar on true
        where l.org_id = x.org and l.cpt like any(a) and coalesce(l.paid, 0) > 0 and not l.denied
          and l.dos < ar.as_of - 120 and ar.balance > 0
        group by l.payer_id, ar.balance having ar.balance >= sum(l.charge)) t;
    end if;
    v_out := v_out || jsonb_build_object(s.rule_key, v_n);
    if v_n > 0 then
      insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, fix_recommendation, evidence)
      values (p_run, x.org, 'specialty', s.rule_key, format(coalesce(d->>'title', s.rule_key || ': %s'), v_n), d->>'detail',
        coalesce(d->>'direction', 'compliance')::finding_direction, s.severity, round(coalesce(v_usd, 0), 2), d->>'fix',
        jsonb_build_object('rule', format('8.12 %s (%s rules v%s)', s.rule_key, s.specialty, s.version), 'count', v_n));
    end if;
  end loop;
  return v_out || jsonb_build_object('note', 'Rules must be validated by the coding lead before launch.');
end $function$;

-- ---------------------------------------------------------------- audiology rules (v1)
insert into specialty_rules (specialty, rule_key, definition, severity, active, version) values
('audiology', 'medicare_hearing_aid', '{"type":"payer_codes_without_modifier","codes":["V50%","V51%","V52%"],"payer_type":"medicare","modifiers":["GY"],
  "title":"%s hearing-aid lines billed to Medicare without GY",
  "detail":"Medicare does not cover hearing aids (V5000-V5299). Without GY the claim looks like a covered service and the balance sits in insurance A/R.",
  "fix":"Add GY (statutorily excluded) or bill the patient or the secondary plan directly.","direction":"lost_revenue"}', 'high', true, '1'),
('audiology', 'gy_no_secondary', '{"type":"modifier_without_secondary","codes":["V50%","V51%","V52%"],"payer_type":"medicare","modifiers":["GY"],
  "title":"%s Medicare hearing-aid lines with GY and no secondary payer",
  "detail":"GY is only useful to get a Medicare denial for a secondary plan. With no secondary payer on file the patient owes the balance.",
  "fix":"Move these balances to patient responsibility instead of waiting on Medicare.","direction":"lost_revenue"}', 'medium', true, '1'),
('audiology', 'hearing_aid_style', '{"type":"denied_carc","codes":["V5%"],"carcs":["4","5","6","16","181","182","189"],
  "title":"%s hearing-aid lines denied for a miscoded or invalid code",
  "detail":"The V-code must match the device style (for example V5257 BTE vs V5256 ITE, V5261 binaural BTE). These lines were denied for an invalid or inconsistent code.",
  "fix":"Check the device style on the invoice, correct the V-code and resubmit.","direction":"lost_revenue"}', 'high', true, '1'),
('audiology', 'benefit_cap', '{"type":"benefit_cap","codes":["V5%"],"setting":"specialty.audiology.benefit_caps",
  "title":"%s members with hearing-aid charges above their plan benefit cap",
  "detail":"Charges above the plan cap (default: BCBS FEP $2,500 per member per 5 years) will not be paid by the plan and overstate insurance A/R.",
  "fix":"Bill the amount above the cap to the patient; caps are editable in Admin > Engine settings.","direction":"lost_revenue"}', 'medium', true, '1'),
('audiology', 'hearing_aid_prior_auth', '{"type":"denied_carc","codes":["V5%"],"carcs":["197","15","62"],
  "title":"%s hearing-aid lines denied for no prior authorization",
  "detail":"These hearing-aid lines were denied because authorization was missing or not valid (CARC 197, 15 or 62).",
  "fix":"Request a retro-authorization where the plan allows it, and check authorization before every fitting.","direction":"lost_revenue"}', 'high', true, '1'),
('audiology', 'audiometry_bundling', '{"type":"together_without_modifier","use_ncci":true,"a":["92557"],"b":["92550","92563","92587"],"scope":"patient_dos","modifiers":["59","XS","XE","XP","XU"],
  "title":"%s visits with 92557 billed with 92550/92563/92587 without a modifier",
  "detail":"Comprehensive audiometry (92557) bundles with tympanometry/reflex (92550), tone decay (92563) and DPOAE (92587) on the same day unless a valid modifier applies.",
  "fix":"Bill only the comprehensive code, or add 59/X only when the tests are truly separate."}', 'medium', true, '1'),
('audiology', 'hearing_timely_filing', '{"type":"filing_limit","codes":["V5%","925%","926%"],
  "title":"%s hearing claims submitted after the payer filing limit",
  "detail":"These hearing claims were submitted later than the payer filing limit set in Admin > Engine settings and are likely unpayable.",
  "fix":"Submit hearing claims within days of the fitting; appeal only with proof of timely filing.","direction":"lost_revenue"}', 'high', true, '1'),
('audiology', 'paid_not_posted', '{"type":"paid_not_posted","codes":["V5%","925%","926%"],
  "title":"%s payers with paid hearing claims that still look open in A/R",
  "detail":"The 835 shows these older hearing claims as paid, but the payer still carries at least that much over 120 days in the A/R aging. Payments may not be posted.",
  "fix":"Post the payments from the 835 and reconcile the payer A/R; move remaining balances to the patient.","direction":"info"}', 'medium', true, '1');
