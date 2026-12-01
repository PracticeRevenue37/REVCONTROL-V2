-- ============================================================================
-- PROPOSED MIGRATION 0183: Zero-Error Readiness (Items 3, 4, 5, 8)
-- STATUS: UNAPPLIED — awaiting backup confirmation + Fiza's explicit "go"
-- Audit math, 13 checks, Summit golden (130 lines / $861.02), existing RLS,
-- and uploads.accept_real = false remain UNCHANGED.
--
-- Baseline function hashes verified read-only 2026-12-01:
--   qa_due_at               : 44094d9573db523b0bc667311256c2f9
--   update_practice_profile : 0d7a5aa49b3c322c40c0a2e56a592aa5
--   baa_accept_v20261130    : 89c37dabd212672c04cadad2fc9559b3
--   engine_enrollment       : 908f9010b24db16349e680739466d951
--   confirm_payer_mapping   : 834842c0145f760b5b8925d769daee08
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Item 3: Guard qa_due_at against NULL input (prevents infinite loop)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.qa_due_at(p_ready timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE d timestamp; n integer := 0;
BEGIN
  IF p_ready IS NULL THEN RETURN NULL; END IF;
  d := p_ready AT TIME ZONE 'UTC';
  WHILE n < 3 LOOP
    d := d + interval '1 day';
    IF extract(isodow FROM d) < 6 THEN n := n + 1; END IF;
  END LOOP;
  RETURN d AT TIME ZONE 'UTC';
END $function$;

-- ----------------------------------------------------------------------------
-- Item 4: Test-org-only synthetic NPI / Tax ID (00 or 99 prefix) + NPPES test skip
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_test_tax_id(p text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT regexp_replace(coalesce(p, ''), '[[:space:]-]', '', 'g') ~ '^(00|99)\d{7}$'
$function$;

CREATE OR REPLACE FUNCTION public.update_practice_profile(
  p_group_npi text,
  p_tax_id_last4 text,
  p_specialty text,
  p_pm_system text,
  p_timezone text,
  p_avg_patients_per_month integer DEFAULT NULL::integer,
  p_avg_patients_per_year integer DEFAULT NULL::integer
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_org uuid := public.my_org_id();
BEGIN
  IF v_org IS NULL OR NOT public.is_org_owner(v_org) THEN
    RAISE EXCEPTION 'Only the practice owner can update the practice profile';
  END IF;
  IF p_group_npi IS NOT NULL AND NOT public.npi_check_digit_ok(p_group_npi) THEN
    RAISE EXCEPTION 'Group NPI must be a valid 10-digit NPI';
  END IF;
  IF p_tax_id_last4 IS NOT NULL AND p_tax_id_last4 !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Tax ID last 4 must be exactly 4 digits';
  END IF;
  IF p_avg_patients_per_month IS NOT NULL AND (p_avg_patients_per_month < 0 OR p_avg_patients_per_month > 10000000) THEN
    RAISE EXCEPTION 'Average patients per month must be between 0 and 10,000,000';
  END IF;
  IF p_avg_patients_per_year IS NOT NULL AND (p_avg_patients_per_year < 0 OR p_avg_patients_per_year > 10000000) THEN
    RAISE EXCEPTION 'Average patients per year must be between 0 and 10,000,000';
  END IF;

  UPDATE public.organizations SET
    group_npi              = coalesce(p_group_npi, group_npi),
    tax_id_last4           = coalesce(p_tax_id_last4, tax_id_last4),
    specialty              = coalesce(p_specialty, specialty),
    pm_system              = coalesce(p_pm_system, pm_system),
    timezone               = coalesce(p_timezone, timezone),
    avg_patients_per_month = p_avg_patients_per_month,
    avg_patients_per_year  = p_avg_patients_per_year
  WHERE id = v_org;
END $function$;

CREATE OR REPLACE FUNCTION public.baa_accept_v20261130(
  p_org uuid, p_actor uuid, p_entity text, p_address text, p_npi_tin text,
  p_signer text, p_title text, p_email text, p_hash text, p_ip inet, p_agree boolean
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; v_npi_tin text; v_is_test boolean;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  v_npi_tin := regexp_replace(coalesce(p_npi_tin,''), '[[:space:]-]', '', 'g');
  IF p_agree IS DISTINCT FROM true OR p_ip IS NULL OR
     coalesce(length(btrim(p_entity)),0) NOT BETWEEN 1 AND 300 OR
     coalesce(length(btrim(p_address)),0) NOT BETWEEN 1 AND 1000 OR
     coalesce(length(btrim(p_signer)),0) NOT BETWEEN 1 AND 300 OR
     (SELECT count(*) FROM regexp_split_to_table(btrim(coalesce(p_signer,'')), '[[:space:]]+') AS part WHERE part ~ '[[:alpha:]]') < 2 OR
     coalesce(length(btrim(p_title)),0) NOT BETWEEN 1 AND 200 OR
     v_npi_tin !~ '^[0-9]{9,10}$' OR
     coalesce(p_hash,'') !~ '^[a-f0-9]{64}$' OR
     coalesce(length(p_email),0) NOT BETWEEN 3 AND 320 THEN
    RAISE EXCEPTION 'BAA_INVALID_ACCEPTANCE' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles
      WHERE id = p_actor AND org_id = p_org AND role = 'practice_owner'
        AND deactivated_at IS NULL) OR
     NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_actor AND email = p_email)
  THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  SELECT coalesce(is_test, false) INTO v_is_test FROM public.organizations WHERE id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BAA_ORG_NOT_FOUND'; END IF;
  IF length(v_npi_tin) = 10 AND NOT public.npi_check_digit_ok(v_npi_tin) THEN
    RAISE EXCEPTION 'BAA_INVALID_ACCEPTANCE' USING ERRCODE = '22023';
  END IF;
  IF length(v_npi_tin) = 9 AND public.is_test_tax_id(v_npi_tin) AND NOT v_is_test THEN
    RAISE EXCEPTION 'BAA_INVALID_ACCEPTANCE' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.baa_agreements
      WHERE org_id = p_org AND baa_version = '2026-11-30') THEN
    RAISE EXCEPTION 'BAA_ALREADY_ACCEPTED';
  END IF;
  INSERT INTO public.baa_agreements
    (org_id,baa_version,signer_id,signer_name,signer_title,signed_ip,signed_at)
  VALUES (p_org,'2026-11-30',p_actor,btrim(p_signer),btrim(p_title),p_ip,clock_timestamp())
  RETURNING id INTO v_id;
  INSERT INTO public.baa_acceptance_details
    (agreement_id,text_sha256,client_entity_name,client_address,client_npi_tin,
     client_signature,signer_email,authority_confirmed)
  VALUES (v_id,p_hash,btrim(p_entity),btrim(p_address),v_npi_tin,
          '/s/ ' || btrim(p_signer),p_email,true);
  UPDATE public.organizations SET lead_status = 'baa_signed'
    WHERE id = p_org AND (lead_status IS NULL OR btrim(lead_status) IN ('', 'signed_up'));
  INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id,ip)
  VALUES(p_actor,p_org,'sign_baa','baa_agreements',v_id,p_ip);
  RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.engine_enrollment(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  x record; p record; n record; v_out jsonb := '[]'; v_issues text[]; v_states text[]; v_checked int := 0;
  v_cred_usd numeric := 0; r record; v_q6 text; v_medicare boolean; v_is_test boolean := false;
begin
  select * into x from _run_ctx(p_run);
  select coalesce(is_test, false) into v_is_test from organizations where id = x.org;
  select array_agg(distinct upper(state)) into v_states from locations where org_id = x.org and state is not null;
  for p in select * from providers where org_id = x.org and coalesce(active, true) order by full_name loop
    v_issues := '{}';
    select * into n from npi_lookups where npi = nullif(trim(p.npi), '');
    select exists (select 1 from v_audit_lines l where l.provider_id = p.id and l.payer_type in ('medicare','medicare_advantage')
                   and l.dos between x.d_start and x.d_end) into v_medicare;
    if coalesce(trim(p.npi), '') = '' then
      v_issues := array_append(v_issues, 'No NPI on file');
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'enrollment', 'missing_npi', format('%s has no NPI on file', p.full_name),
        'Every rendering provider needs a valid individual NPI.', p.id, 'compliance', 'high', 0,
        jsonb_build_object('rule', '8.8 NPI present'));
    elsif v_is_test and public.npi_check_digit_ok(trim(p.npi)) then
      v_issues := array_append(v_issues, 'Not checked (test)');
    elsif n is null then
      v_issues := array_append(v_issues, 'NPPES not checked');
    else
      v_checked := v_checked + 1;
      if not n.found then
        v_issues := array_append(v_issues, 'NPI not found in NPPES');
        insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
        values (p_run, x.org, 'enrollment', 'npi_not_found', format('NPI %s for %s is not in the NPPES registry', p.npi, p.full_name),
          'Claims with an invalid rendering NPI are denied.', p.id, 'compliance', 'high', 0,
          jsonb_build_object('rule', '8.8 NPPES lookup', 'npi', p.npi));
      else
        if coalesce(n.status, 'A') <> 'A' then
          v_issues := array_append(v_issues, 'NPI is not active');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'npi_inactive', format('NPI for %s is not active in NPPES', p.full_name),
            'An inactive NPI causes denials. Update the NPPES record.', p.id, 'compliance', 'high', 0,
            jsonb_build_object('rule', '8.8 NPPES status', 'status', n.status));
        end if;
        if n.last_name is not null and norm_name(n.last_name) <> (split_person_name(p.full_name)).last_name then
          v_issues := array_append(v_issues, 'Name differs from NPPES');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'name_mismatch', format('%s: name does not match the NPPES record', p.full_name),
            format('NPPES lists this NPI as %s. Check the NPI entered in your system.', n.name), p.id, 'compliance', 'medium', 0,
            jsonb_build_object('rule', '8.8 NPPES name', 'nppes_name', n.name));
        end if;
        if coalesce(p.specialty, '') <> '' and n.primary_taxonomy_desc is not null
           and position(lower(split_part(p.specialty, ' ', 1)) in lower(n.primary_taxonomy_desc)) = 0 then
          v_issues := array_append(v_issues, 'Taxonomy differs from specialty');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'taxonomy_mismatch', format('%s: NPPES taxonomy is "%s"', p.full_name, n.primary_taxonomy_desc),
            format('Specialty on file is %s. A taxonomy that does not match can cause payer edits.', p.specialty), p.id, 'info', 'low', 0,
            jsonb_build_object('rule', '8.8 taxonomy vs specialty', 'taxonomy', n.primary_taxonomy_code));
        end if;
        if v_states is not null and n.practice_states is not null and not (n.practice_states && v_states) then
          v_issues := array_append(v_issues, 'Practice location not listed in NPPES');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'location_mismatch', format('%s is not listed at a practice location in your state', p.full_name),
            format('NPPES practice location state(s): %s. Your locations: %s.', array_to_string(n.practice_states, ', '), array_to_string(v_states, ', ')),
            p.id, 'compliance', 'medium', 0, jsonb_build_object('rule', '8.8 NPPES practice location'));
        end if;
        if v_medicare and n.pecos_enrolled is false then
          v_issues := array_append(v_issues, 'Not found in Medicare PECOS data');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'pecos', format('%s bills Medicare but is not in the PECOS enrollment data', p.full_name),
            'Confirm Medicare enrollment before billing Medicare for this provider.', p.id, 'compliance', 'high', 0,
            jsonb_build_object('rule', '8.8 PECOS enrollment'));
        end if;
      end if;
    end if;
    v_out := v_out || jsonb_build_object('provider_id', p.id, 'provider', p.full_name, 'npi', p.npi,
      'nppes', case
        when v_is_test and coalesce(trim(p.npi), '') <> '' and public.npi_check_digit_ok(trim(p.npi)) then 'not_checked_test'
        when n is null then 'not_checked'
        when not n.found then 'not_found'
        else coalesce(n.status, 'A')
      end,
      'taxonomy', case when v_is_test then null else n.primary_taxonomy_desc end,
      'pecos', case when v_is_test then null else n.pecos_enrolled end,
      'issues', to_jsonb(v_issues));
  end loop;
  for r in select pr.id, pr.full_name, count(*) n, sum(line_expected_allowed(x.org, l.payer_id, l.cpt, l.units, l.charge)) usd
           from v_audit_lines l join providers pr on pr.id = l.provider_id
           where l.org_id = x.org and l.dos between x.d_start and x.d_end and l.denial_category = 'credentialing'
           group by pr.id, pr.full_name loop
    v_cred_usd := v_cred_usd + coalesce(r.usd, 0);
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'enrollment', 'credentialing_denials', format('%s: %s lines denied for provider enrollment reasons', r.full_name, r.n),
      'Denials with provider-related reason codes (B7, 170, 185). Check payer enrollment for this provider.', r.id,
      'lost_revenue', 'medium', round(coalesce(r.usd, 0) * x.ann, 2),
      jsonb_build_object('rule', '8.8 provider-related CARC denials (annualized)', 'lines', r.n));
  end loop;
  select answers->>'q6_new_provider' into v_q6 from questionnaire_responses where org_id = x.org;
  if v_q6 in ('sometimes', 'often') then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'enrollment', 'pre_enrollment_visits', 'New providers see patients before enrollment is complete',
      'Questionnaire answer. Visits before enrollment are often denied and cannot be rebilled.', 'compliance',
      (case when v_q6 = 'often' then 'high' else 'medium' end)::severity, 0,
      jsonb_build_object('rule', '8.8 questionnaire q6', 'answer', v_q6));
  end if;
  return jsonb_build_object('providers', v_out, 'nppes_checked', v_checked,
    'credentialing_denials_usd', round(v_cred_usd * x.ann, 2),
    'note', case
      when v_is_test then 'NPPES registry checks are skipped for Test organizations.'
      when v_checked = 0 then 'NPPES registry could not be reached; NPI checks will run on the next audit.'
    end);
end $function$;

-- ----------------------------------------------------------------------------
-- Items 5 & 8: Payers financial_class column, payer ID index, sync confirm,
-- and read-only org-scoped detected_payers_summary RPC
-- ----------------------------------------------------------------------------
ALTER TABLE public.payers ADD COLUMN IF NOT EXISTS financial_class text;

CREATE INDEX IF NOT EXISTS payers_org_edi_id_idx
  ON public.payers (org_id, upper(payer_id_edi))
  WHERE payer_id_edi IS NOT NULL;

CREATE OR REPLACE FUNCTION public.confirm_payer_mapping(p_payer uuid, p_standard text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o uuid;
BEGIN
  SELECT org_id INTO o FROM payers WHERE id = p_payer;
  IF o IS NULL OR NOT (public.is_org_owner(o) OR public.is_admin()) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  IF p_standard IS NULL OR length(btrim(p_standard)) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'Choose a payer name'; END IF;
  UPDATE payers SET standard_name = btrim(p_standard), standard_confirmed = true, confirmed = true WHERE id = p_payer;
  INSERT INTO audit_log(actor_id, org_id, action, entity, entity_id) VALUES (auth.uid(), o, 'confirm_payer_mapping', 'payers', p_payer);
END $function$;

CREATE OR REPLACE FUNCTION public.detected_payers_summary(p_org uuid)
 RETURNS TABLE(
   id uuid,
   name text,
   payer_id_edi text,
   financial_class text,
   payer_type text,
   standard_name text,
   standard_confirmed boolean,
   claims_count bigint,
   total_charges numeric,
   total_paid numeric
 )
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_org IS NULL OR NOT public.security_session_valid() OR NOT (public.is_member(p_org) OR public.is_admin()) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH c_agg AS (
    SELECT c.payer_id,
           count(*)::bigint AS claims_count,
           coalesce(sum(c.total_charge), 0)::numeric AS total_charges,
           coalesce(sum(c.total_paid), 0)::numeric AS claim_paid
      FROM public.claims c
     WHERE c.org_id = p_org AND c.payer_id IS NOT NULL
     GROUP BY c.payer_id
  ),
  r_agg AS (
    SELECT r.payer_id,
           coalesce(sum(r.paid), 0)::numeric AS remit_paid
      FROM public.remits r
     WHERE r.org_id = p_org AND r.payer_id IS NOT NULL
     GROUP BY r.payer_id
  )
  SELECT
    p.id,
    p.name,
    p.payer_id_edi,
    p.financial_class,
    p.payer_type,
    p.standard_name,
    p.standard_confirmed,
    coalesce(c.claims_count, 0)::bigint AS claims_count,
    round(coalesce(c.total_charges, 0), 2) AS total_charges,
    round(coalesce(r.remit_paid, c.claim_paid, 0), 2) AS total_paid
  FROM public.payers p
  LEFT JOIN c_agg c ON c.payer_id = p.id
  LEFT JOIN r_agg r ON r.payer_id = p.id
  WHERE p.org_id = p_org
  ORDER BY p.standard_confirmed ASC, coalesce(c.total_charges, 0) DESC, p.name ASC;
END $function$;

-- Explicit least-privilege grants
REVOKE ALL ON FUNCTION public.is_test_tax_id(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_test_tax_id(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.baa_accept_v20261130(uuid, uuid, text, text, text, text, text, text, text, inet, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.baa_accept_v20261130(uuid, uuid, text, text, text, text, text, text, text, inet, boolean) TO service_role;

REVOKE ALL ON FUNCTION public.detected_payers_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.detected_payers_summary(uuid) TO authenticated, service_role;

-- ============================================================================
-- POSTCHECK (run read-only after applying)
-- ============================================================================
-- SELECT key, value FROM engine_settings WHERE key = 'uploads.accept_real';
-- SELECT column_name FROM information_schema.columns WHERE table_name='payers' AND column_name='financial_class';
-- SELECT proname, has_function_privilege('anon', oid, 'EXECUTE') anon_exec,
--        has_function_privilege('authenticated', oid, 'EXECUTE') auth_exec,
--        has_function_privilege('service_role', oid, 'EXECUTE') sr_exec
--   FROM pg_proc WHERE pronamespace='public'::regnamespace
--    AND proname IN ('qa_due_at','is_test_tax_id','update_practice_profile','baa_accept_v20261130','engine_enrollment','confirm_payer_mapping','detected_payers_summary')
--   ORDER BY proname;