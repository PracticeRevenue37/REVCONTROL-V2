-- PROPOSED ONLY; synthetic equivalence/performance checks and SQL go required.
CREATE OR REPLACE FUNCTION public.appeal_workbench(p_org uuid)
 RETURNS TABLE(denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[], category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis integer, appeal_deadline date, days_left integer, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date, recovered_amount numeric, attachments jsonb, updated_at timestamp with time zone, standard_estimate numeric, default_rate numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return query
  with g as (select * from appeal_group_rates(p_org) r where r.closed >= v_min),
   allowed_by_code as materialized (
     select c.payer_id, cl.cpt, avg(cl.allowed / nullif(cl.units, 0)) as unit_allowed
     from public.claim_lines cl join public.claims c on c.id = cl.claim_id
     where cl.org_id = p_org and cl.allowed > 0 group by c.payer_id, cl.cpt
   ),
   allowed_by_payer as materialized (
     select c.payer_id, sum(cl.allowed) / nullif(sum(cl.charge), 0) as charge_ratio
     from public.claim_lines cl join public.claims c on c.id = cl.claim_id
     where cl.org_id = p_org and cl.allowed > 0 group by c.payer_id
   ),
  base as (
    select d.id, a.id aid, a.status ast,
      case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end lc,
      coalesce(py.name, 'Unknown payer') pn,
      d.carc dc, d.rarc dr, coalesce(d.category, 'other') cat, coalesce(d.denied_amount, cl.charge) amt,
      round(coalesce(ac.unit_allowed * cl.units, ar.charge_ratio * cl.charge, 0), 2) ex, g.rate gr, g.closed gc, d.appeal_deadline dl,
      c.claim_number cn, cl.cpt cp, a.letter_text is not null hl, coalesce(a.letter_ai, false) la, a.sent_at, a.pending_at, a.closed_at,
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at
    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
     left join allowed_by_code ac on ac.payer_id = d.payer_id and ac.cpt = cl.cpt
     left join allowed_by_payer ar on ar.payer_id = d.payer_id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
          and (d.appeal_deadline is null or d.appeal_deadline >= current_date))))
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl and b.cat <> 'eligibility', b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at,
    case when b.cat = 'timely_filing' then null else round(b.ex * v_over, 2) end, v_over
  from base b order by b.dl nulls last, b.amt desc;
end $function$;

CREATE OR REPLACE FUNCTION public.data_quality_issues(p_org uuid)
 RETURNS TABLE(line_id uuid, issue text, claim_ref text, dos date, code text, detail text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE has_cpt_ref boolean := EXISTS (SELECT 1 FROM ref_mpfs LIMIT 1); has_icd_ref boolean := EXISTS (SELECT 1 FROM ref_icd10 LIMIT 1);
BEGIN
  IF NOT public.dq_can_read(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  WITH l AS MATERIALIZED (
    SELECT cl.id, cl.cpt, cl.icd10, cl.charge, cl.paid, cl.modifiers, cl.units, c.claim_number, c.dos, c.payer_id, c.provider_id, cl.claim_id, c.patient_hash, pr.npi AS rendering_npi
      FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id LEFT JOIN providers pr ON pr.id = c.provider_id AND pr.org_id = c.org_id WHERE c.org_id = p_org
  ), mask AS MATERIALIZED (SELECT l.*, CASE WHEN l.claim_number IS NULL THEN '—' ELSE '••••' || right(l.claim_number, 4) END AS ref FROM l)
  SELECT m.id, 'missing_charge'::text, m.ref, m.dos, m.cpt, 'Billed amount is missing'::text FROM mask m WHERE m.charge IS NULL
  UNION ALL SELECT m.id, 'future_dos', m.ref, m.dos, m.cpt, 'Date of service is in the future' FROM mask m WHERE m.dos > current_date
  UNION ALL SELECT m.id, 'old_dos', m.ref, m.dos, m.cpt, 'Date of service is more than 3 years old' FROM mask m WHERE m.dos < current_date - interval '3 years'
  UNION ALL SELECT m.id, 'nonpositive_charge', m.ref, m.dos, m.cpt, 'Billed amount is zero or negative' FROM mask m WHERE m.charge IS NOT NULL AND m.charge <= 0
  UNION ALL SELECT m.id, 'paid_gt_billed', m.ref, m.dos, m.cpt, 'Paid amount is greater than billed' FROM mask m WHERE m.charge > 0 AND m.paid > m.charge
  UNION ALL SELECT m.id, 'unknown_cpt', m.ref, m.dos, m.cpt, 'CPT/HCPCS code not found in reference tables' FROM mask m
     WHERE has_cpt_ref AND NOT EXISTS (SELECT 1 FROM ref_hcpcs h WHERE h.code = upper(m.cpt)) AND NOT EXISTS (SELECT 1 FROM ref_mpfs f WHERE f.cpt = upper(m.cpt))
  UNION ALL SELECT m.id, 'unknown_icd10', m.ref, m.dos, x.code, 'ICD-10 code not found in reference tables' FROM mask m
     CROSS JOIN LATERAL unnest(m.icd10) AS x(code)
     WHERE has_icd_ref AND x.code IS NOT NULL AND btrim(x.code) <> '' AND NOT EXISTS (SELECT 1 FROM ref_icd10 i WHERE i.code = upper(replace(x.code, '.', '')))
  UNION ALL SELECT d.id, 'duplicate_line', d.ref, d.dos, d.cpt,
    'Same patient, date, code, modifiers and rendering NPI on different claims'
  FROM (
    SELECT n.*,
      dense_rank() OVER (PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi ORDER BY n.claim_number, n.claim_id) AS claim_rank,
      row_number() OVER (PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi, n.claim_id ORDER BY n.id) AS line_rank
    FROM (
      SELECT m.*, ARRAY(SELECT v FROM unnest(coalesce(m.modifiers, '{}'::text[])) u(v) ORDER BY v) AS modifier_key
      FROM mask m
      WHERE nullif(btrim(m.patient_hash), '') IS NOT NULL
        AND nullif(btrim(m.rendering_npi), '') IS NOT NULL
        AND NOT (coalesce(m.modifiers, '{}'::text[]) && ARRAY['76','77'])
    ) n
  ) d WHERE d.claim_rank > 1 AND d.line_rank = 1
  UNION ALL SELECT m.id, 'payer_unconfirmed', m.ref, m.dos, m.cpt, 'Payer name not yet matched to the standard list' FROM mask m
     JOIN payers p ON p.id = m.payer_id WHERE NOT p.standard_confirmed
  UNION ALL SELECT m.id, 'missing_provider', m.ref, m.dos, m.cpt, 'Rendering provider not matched' FROM mask m WHERE m.provider_id IS NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.data_quality_report(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result jsonb; total bigint; flagged bigint; issues jsonb; blocking text[] := '{}'; unmapped bigint; missing_charge bigint;
BEGIN
  IF NOT public.dq_can_read_summary(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  -- Lets the nested line-level call run for summary-only callers (sales); cleared before returning.
  PERFORM set_config('app.dq_summary_org', p_org::text, true);
  SELECT count(*) INTO total FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id WHERE c.org_id = p_org;
  WITH d AS MATERIALIZED (SELECT * FROM public.data_quality_issues(p_org))
  SELECT (SELECT count(DISTINCT line_id) FROM d WHERE issue <> 'payer_unconfirmed'),
         (SELECT count(*) FROM d WHERE issue = 'missing_charge'),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('code', issue, 'count', n) ORDER BY n DESC), '[]'::jsonb)
            FROM (SELECT issue, count(*) n FROM d GROUP BY issue) s)
    INTO flagged, missing_charge, issues;
  SELECT count(*) INTO unmapped FROM files WHERE org_id = p_org AND status = 'needs_mapping';
  IF total = 0 THEN blocking := array_append(blocking, 'no_claim_lines'); END IF;
  IF missing_charge > 0 THEN blocking := array_append(blocking, 'missing_charge'); END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('837P','charge_detail')) THEN
    blocking := array_append(blocking,'missing_claims_file');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('835','payment_detail')) THEN
    blocking := array_append(blocking,'missing_835');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type='ar_aging') THEN
    blocking := array_append(blocking,'missing_ar_aging');
  END IF;
  result := jsonb_build_object('total_lines',total,'passed_lines',total-flagged,
    'score',CASE WHEN total=0 THEN 0 ELSE floor(100.0*(total-flagged)/total)::int END,
    'blocking',cardinality(blocking)>0,'blocking_reasons',to_jsonb(blocking),
    'files_missing_columns',unmapped,'issues',issues,'checked_at',now());
  PERFORM set_config('app.dq_summary_org', '', true);
  RETURN result;
END $function$;
