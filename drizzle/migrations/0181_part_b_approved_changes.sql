-- ============================================================================
-- 0181: Part B approved changes (#8 profile patient volume, #4 admin-only
--       reviewer certifications, #5 provider-editable draft appeal letters &
--       5 templates, #6 adjustments_log flag OFF + remits.adjustment_amount +
--       adjustment_reviews table & RPCs)
-- Note: #1, #2, #3, #7 require no SQL; BAA text/stored BAAs and all 13 audit
--       checks / audit math / Summit golden remain unchanged.
-- ============================================================================

-- 1. #8 Average patients per month & year on organizations (never in BAA)
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS avg_patients_per_month integer,
  ADD COLUMN IF NOT EXISTS avg_patients_per_year integer;

ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_avg_patients_per_month_check;
ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_avg_patients_per_month_check
  CHECK (avg_patients_per_month IS NULL OR avg_patients_per_month BETWEEN 0 AND 10000000);

ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_avg_patients_per_year_check;
ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_avg_patients_per_year_check
  CHECK (avg_patients_per_year IS NULL OR avg_patients_per_year BETWEEN 0 AND 10000000);

DROP FUNCTION IF EXISTS public.update_practice_profile(text, text, text, text, text);
CREATE FUNCTION public.update_practice_profile(
  p_group_npi text,
  p_tax_id_last4 text,
  p_specialty text,
  p_pm_system text,
  p_timezone text,
  p_avg_patients_per_month integer DEFAULT NULL,
  p_avg_patients_per_year integer DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_org uuid := public.my_org_id();
BEGIN
  IF v_org IS NULL OR NOT public.is_org_owner(v_org) THEN
    RAISE EXCEPTION 'Only the practice owner can update the practice profile';
  END IF;
  IF p_group_npi IS NOT NULL AND p_group_npi !~ '^\d{10}$' THEN
    RAISE EXCEPTION 'Group NPI must be exactly 10 digits';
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
END $$;

REVOKE EXECUTE ON FUNCTION public.update_practice_profile(text, text, text, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_practice_profile(text, text, text, text, text, integer, integer) TO authenticated, service_role;

-- 2. #4 Admin-only reviewer certifications on profiles (direct UPDATE remains full_name/phone only)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS certified_rcm_specialist boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cpc_certified_coder boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c
    CROSS JOIN LATERAL aclexplode(c.relacl) a
    WHERE c.oid = 'public.profiles'::regclass
      AND c.relacl IS NOT NULL
      AND a.grantee = 'authenticated'::regrole
      AND a.privilege_type = 'UPDATE'
  ) OR EXISTS (
    SELECT 1 FROM pg_attribute att
    CROSS JOIN LATERAL aclexplode(att.attacl) a
    WHERE att.attrelid = 'public.profiles'::regclass
      AND att.attnum > 0 AND NOT att.attisdropped
      AND att.attacl IS NOT NULL
      AND a.grantee = 'authenticated'::regrole
      AND a.privilege_type = 'UPDATE'
      AND att.attname NOT IN ('full_name', 'phone')
  ) THEN
    RAISE EXCEPTION 'PROFILES_UPDATE_GRANTS_WIDER_THAN_FULL_NAME_PHONE';
  END IF;
END $$;
REVOKE UPDATE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (full_name, phone) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_user_certifications(
  p_user uuid,
  p_rcm_specialist boolean,
  p_cpc_coder boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.security_require_step_up();
  PERFORM public.require_admin();
  UPDATE public.profiles
  SET certified_rcm_specialist = coalesce(p_rcm_specialist, false),
      cpc_certified_coder      = coalesce(p_cpc_coder, false)
  WHERE id = p_user AND org_id = '00000000-0000-0000-0000-000000000001';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Internal staff user not found';
  END IF;
  INSERT INTO public.audit_log (actor_id, action, entity, entity_id)
  VALUES (auth.uid(), 'admin_set_user_certifications', 'profiles', p_user);
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_set_user_certifications(uuid, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_certifications(uuid, boolean, boolean) TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.admin_list_users();
CREATE FUNCTION public.admin_list_users()
RETURNS TABLE(
  user_id uuid,
  full_name text,
  email text,
  role app_role,
  mfa_enrolled boolean,
  last_sign_in_at timestamptz,
  created_at timestamptz,
  assignments integer,
  certified_rcm_specialist boolean,
  cpc_certified_coder boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name, u.email::text, p.role,
         exists (SELECT 1 FROM auth.mfa_factors m WHERE m.user_id = p.id AND m.status = 'verified'),
         u.last_sign_in_at, p.created_at,
         (SELECT count(*)::int FROM public.org_assignments a WHERE a.user_id = p.id),
         p.certified_rcm_specialist,
         p.cpc_certified_coder
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE public.is_admin() AND p.org_id = '00000000-0000-0000-0000-000000000001'
  ORDER BY p.role, p.full_name
$$;

REVOKE EXECUTE ON FUNCTION public.admin_list_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.tier2_encounter_detail(p_run uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE run record;
BEGIN
  SELECT * INTO run FROM public.audit_runs WHERE id = p_run;
  IF run IS NULL OR NOT public.can_see_phi(run.org_id) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF NOT public.is_internal_reviewer() AND NOT EXISTS (
    SELECT 1 FROM public.reports WHERE run_id = p_run AND published_at IS NOT NULL AND unpublished_at IS NULL
  ) THEN
    RETURN '[]';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'encounter_id', e.id,
      'dos', c.dos,
      'provider', pr.full_name,
      'stratum', e.stratum,
      'note_status', e.note_status,
      'reviewed_by_certified', exists (
        SELECT 1
        FROM public.qa_reviews qr
        JOIN public.profiles rp ON rp.id = qr.reviewer_id
        WHERE qr.sample_encounter_id = e.id
          AND rp.certified_rcm_specialist = true
          AND rp.cpc_certified_coder = true
      ),
      'billed', (
        SELECT string_agg(cl.cpt || coalesce('-' || nullif(array_to_string(cl.modifiers, ','), ''), ''), ', ' ORDER BY cl.line_no)
        FROM public.claim_lines cl WHERE cl.claim_id = c.id
      ),
      'findings', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'title', f.title, 'direction', f.direction,
          'billed', f.evidence->>'billed',
          'supported', coalesce(f.evidence->'coder_edit'->>'supported', f.evidence->>'supported'),
          'rationale', f.detail, 'evidence', f.evidence->'quotes', 'dollar_impact', f.dollar_impact
        )), '[]')
        FROM public.findings f
        WHERE f.sample_encounter_id = e.id AND f.status IN ('qa_accepted', 'qa_edited')
      )
    ) ORDER BY pr.full_name, c.dos), '[]')
    FROM public.sample_encounters e
    JOIN public.claims c ON c.id = e.claim_id
    LEFT JOIN public.providers pr ON pr.id = e.provider_id
    WHERE e.run_id = p_run
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.tier2_encounter_detail(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tier2_encounter_detail(uuid) TO authenticated, service_role;

-- 3. #5 Provider-editable draft appeal letters + coding & bundling templates
ALTER TABLE public.appeals DROP CONSTRAINT IF EXISTS appeals_letter_category_check;
ALTER TABLE public.appeals
  ADD CONSTRAINT appeals_letter_category_check
  CHECK (
    letter_category IS NULL OR
    letter_category IN ('medical_necessity','timely_filing','authorization','coding','bundling','bundling_modifier','missing_info')
  );

CREATE OR REPLACE FUNCTION public.appeal_letter_category(p_denial_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_denial_category
    WHEN 'medical_necessity' THEN 'medical_necessity'
    WHEN 'coding_bundling'   THEN 'bundling'
    WHEN 'coding'            THEN 'coding'
    WHEN 'bundling'          THEN 'bundling'
    WHEN 'timely_filing'     THEN 'timely_filing'
    WHEN 'missing_info'      THEN 'missing_info'
    WHEN 'prior_auth'        THEN 'authorization'
    ELSE NULL END
$$;

CREATE OR REPLACE FUNCTION public.appeal_letter_editable(p_appeal uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE a public.appeals; v jsonb;
BEGIN
  SELECT * INTO a FROM public.appeals WHERE id = p_appeal;
  IF a.id IS NULL OR NOT public.security_session_valid() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF NOT (
    (public.is_internal_reviewer() AND public.can_manage_actions(a.org_id))
    OR public.is_practice_user(a.org_id)
  ) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  SELECT jsonb_build_object(
    'appeal_id', a.id, 'org_id', a.org_id, 'status', a.status,
    'letter_category', a.letter_category, 'letter_text', a.letter_text,
    'practice', o.name, 'group_npi', o.group_npi, 'provider', pr.full_name, 'provider_npi', pr.npi,
    'payer', coalesce(py.name, 'Unknown payer'),
    'claim_number', c.claim_number, 'dos', c.dos, 'submitted', c.claim_created,
    'cpt', cl.cpt, 'modifiers', array_to_string(cl.modifiers, ','),
    'icd10', array_to_string(cl.icd10, ', '), 'units', cl.units,
    'charge', cl.charge, 'denied_amount', coalesce(d.denied_amount, cl.charge),
    'carc', d.carc, 'rarc', array_to_string(d.rarc, ', '),
    'denial_date', d.denial_date, 'appeal_deadline', d.appeal_deadline
  ) INTO v
  FROM public.denials d
  JOIN public.claim_lines cl ON cl.id = d.claim_line_id
  JOIN public.claims c ON c.id = cl.claim_id
  JOIN public.organizations o ON o.id = a.org_id
  LEFT JOIN public.providers pr ON pr.id = c.provider_id
  LEFT JOIN public.payers py ON py.id = d.payer_id
  WHERE d.id = a.denial_id;
  RETURN v;
END $$;

REVOKE EXECUTE ON FUNCTION public.appeal_letter_editable(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.appeal_letter_editable(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.appeal_save_letter_edit(
  p_appeal uuid,
  p_text text,
  p_category text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE a public.appeals;
BEGIN
  SELECT * INTO a FROM public.appeals WHERE id = p_appeal;
  IF a.id IS NULL OR NOT public.security_session_valid() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF NOT (
    (public.is_internal_reviewer() AND public.can_manage_actions(a.org_id))
    OR public.is_practice_user(a.org_id)
  ) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF a.status <> 'draft' THEN
    RAISE EXCEPTION 'Only draft letters can be edited before sending';
  END IF;
  IF p_text IS NULL OR length(p_text) < 200 OR length(p_text) > 8000 THEN
    RAISE EXCEPTION 'Letter text is not valid';
  END IF;
  IF regexp_replace(p_text, '\{\{[A-Z][A-Z0-9_]*\}\}', '', 'g') ~ '[0-9]' THEN
    RAISE EXCEPTION 'Letter wording may not contain numbers';
  END IF;
  IF p_category IS NOT NULL AND p_category NOT IN ('medical_necessity','timely_filing','authorization','coding','bundling','bundling_modifier','missing_info') THEN
    RAISE EXCEPTION 'Letter text is not valid';
  END IF;

  UPDATE public.appeals
  SET letter_text       = p_text,
      letter_category   = coalesce(p_category, letter_category),
      letter_ai         = false,
      letter_checked_at = now(),
      updated_at        = now()
  WHERE id = p_appeal;

  INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id)
  VALUES (auth.uid(), a.org_id, 'appeal_letter_edited', 'appeals', p_appeal);
END $$;

REVOKE EXECUTE ON FUNCTION public.appeal_save_letter_edit(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.appeal_save_letter_edit(uuid, text, text) TO authenticated, service_role;

-- 4. #6 Adjustments log (default OFF feature flag) + remits.adjustment_amount + adjustment_reviews
INSERT INTO public.feature_flags (flag, enabled, rollout_percent, organization_allow_list)
VALUES ('adjustments_log', false, 0, '{}')
ON CONFLICT (flag) DO NOTHING;

ALTER TABLE public.remits
  ADD COLUMN IF NOT EXISTS adjustment_amount numeric(12,2);

CREATE TABLE IF NOT EXISTS public.adjustment_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  remit_id uuid NOT NULL UNIQUE REFERENCES public.remits(id) ON DELETE CASCADE,
  marked_for_reversal boolean NOT NULL DEFAULT false,
  note text CHECK (note IS NULL OR char_length(note) <= 500),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.adjustment_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.adjustment_reviews TO authenticated;
GRANT ALL ON public.adjustment_reviews TO service_role;

ALTER TABLE public.adjustment_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "security_session_max" ON public.adjustment_reviews;
CREATE POLICY "security_session_max" ON public.adjustment_reviews
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.security_session_valid()))
  WITH CHECK ((SELECT public.security_session_valid()));

DROP POLICY IF EXISTS "adjustment_reviews_read" ON public.adjustment_reviews;
CREATE POLICY "adjustment_reviews_read" ON public.adjustment_reviews
  FOR SELECT TO authenticated
  USING (public.can_see_phi(org_id));
-- Writes only through adjustment_mark_reversal (SECURITY DEFINER, can_manage_actions).

CREATE INDEX IF NOT EXISTS adjustment_reviews_org_idx ON public.adjustment_reviews (org_id, updated_at DESC);

CREATE OR REPLACE FUNCTION public.adjustment_log_list(p_org uuid)
RETURNS TABLE(
  remit_id uuid,
  claim_ref text,
  dos date,
  check_date date,
  payer text,
  payer_type text,
  provider text,
  cpt text,
  billed numeric,
  allowed numeric,
  paid numeric,
  contracted_allowed numeric,
  group_code text,
  carc text,
  adjustment_amount numeric,
  appeal_deadline date,
  marked_for_reversal boolean,
  reversal_note text,
  reversal_updated_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_org IS NULL
     OR NOT public.security_session_valid()
     OR NOT public.can_see_phi(p_org)
     OR NOT public.feature_enabled('adjustments_log', p_org)
  THEN
    RAISE EXCEPTION 'Forbidden' USING errcode = '42501';
  END IF;

  RETURN QUERY
  SELECT
    r.id AS remit_id,
    CASE WHEN c.claim_number IS NULL THEN NULL ELSE '••' || right(c.claim_number, 4) END AS claim_ref,
    c.dos,
    r.check_date,
    coalesce(py.name, 'Unknown payer') AS payer,
    py.payer_type,
    coalesce(pr.full_name, 'Unassigned') AS provider,
    cl.cpt,
    r.billed,
    r.allowed,
    r.paid,
    fs.rate AS contracted_allowed,
    coalesce(adj.grp, d.group_code) AS group_code,
    coalesce(nullif(adj.carc, ''), d.carc) AS carc,
    coalesce(r.adjustment_amount, adj.amt, 0)::numeric AS adjustment_amount,
    d.appeal_deadline,
    coalesce(ar.marked_for_reversal, false) AS marked_for_reversal,
    ar.note AS reversal_note,
    ar.updated_at AS reversal_updated_at
  FROM public.remits r
  JOIN public.claim_lines cl ON cl.id = r.claim_line_id
  JOIN public.claims c ON c.id = cl.claim_id
  LEFT JOIN public.payers py ON py.id = coalesce(r.payer_id, c.payer_id)
  LEFT JOIN public.providers pr ON pr.id = c.provider_id
  LEFT JOIN public.denials d ON d.claim_line_id = r.claim_line_id
  LEFT JOIN public.adjustment_reviews ar ON ar.remit_id = r.id
  LEFT JOIN LATERAL (
    SELECT f.rate
    FROM public.fee_schedules f
    WHERE f.org_id = p_org
      AND f.payer_id = coalesce(r.payer_id, c.payer_id)
      AND f.cpt = cl.cpt
    ORDER BY f.effective_from DESC NULLS LAST
    LIMIT 1
  ) fs ON true
  LEFT JOIN LATERAL (
    SELECT
      nullif(upper(trim(a->>'group')), '') AS grp,
      nullif(upper(trim(a->>'carc')), '') AS carc,
      CASE WHEN (a->>'amount') ~ '^-?[0-9]+(\.[0-9]+)?$' THEN (a->>'amount')::numeric ELSE NULL END AS amt
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.adjustments) = 'array' THEN r.adjustments ELSE '[]'::jsonb END) a
    WHERE coalesce(upper(a->>'group'), '') <> 'PR'
    LIMIT 1
  ) adj ON true
  WHERE r.org_id = p_org
    AND coalesce(r.check_date, c.dos) >= (current_date - interval '12 months')::date
    AND coalesce(r.adjustment_amount, adj.amt, 0) <> 0
  ORDER BY coalesce(r.check_date, c.dos) DESC NULLS LAST, r.id
  LIMIT 2000;
END $$;

REVOKE EXECUTE ON FUNCTION public.adjustment_log_list(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjustment_log_list(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.adjustment_mark_reversal(
  p_remit uuid,
  p_marked boolean,
  p_note text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_org uuid;
BEGIN
  SELECT org_id INTO v_org FROM public.remits WHERE id = p_remit;
  IF v_org IS NULL
     OR NOT public.security_session_valid()
     OR NOT public.can_manage_actions(v_org)
     OR NOT public.feature_enabled('adjustments_log', v_org)
  THEN
    RAISE EXCEPTION 'Forbidden' USING errcode = '42501';
  END IF;
  IF p_marked AND coalesce(length(trim(p_note)), 0) = 0 THEN
    RAISE EXCEPTION 'Enter a note explaining why to reverse this adjustment';
  END IF;
  IF p_note IS NOT NULL AND char_length(trim(p_note)) > 500 THEN
    RAISE EXCEPTION 'Note must be 500 characters or fewer';
  END IF;

  INSERT INTO public.adjustment_reviews (org_id, remit_id, marked_for_reversal, note, updated_by, updated_at)
  VALUES (v_org, p_remit, coalesce(p_marked, false), nullif(trim(coalesce(p_note, '')), ''), auth.uid(), now())
  ON CONFLICT (remit_id) DO UPDATE
  SET marked_for_reversal = EXCLUDED.marked_for_reversal,
      note                = EXCLUDED.note,
      updated_by          = EXCLUDED.updated_by,
      updated_at          = now();

  INSERT INTO public.audit_log (org_id, actor_id, action, entity, entity_id)
  VALUES (
    v_org,
    auth.uid(),
    CASE WHEN p_marked THEN 'adjustment_marked_reversal' ELSE 'adjustment_unmarked_reversal' END,
    'remits',
    p_remit
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.adjustment_mark_reversal(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjustment_mark_reversal(uuid, boolean, text) TO authenticated, service_role;

-- 5. appeal_workbench returns modifiers and reviewed_by_certified
DROP FUNCTION IF EXISTS public.appeal_workbench(uuid);
CREATE FUNCTION public.appeal_workbench(p_org uuid)
 RETURNS TABLE(denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[], category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis integer, appeal_deadline date, days_left integer, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date, recovered_amount numeric, attachments jsonb, updated_at timestamp with time zone, standard_estimate numeric, default_rate numeric, modifiers text, reviewed_by_certified boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not (public.is_internal_reviewer() AND public.can_manage_actions(p_org)) then raise exception 'Not allowed'; end if;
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
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at,
      nullif(array_to_string(cl.modifiers, ','), '') mods,
      (
        a.id is not null and (
          coalesce(rp.certified_rcm_specialist and rp.cpc_certified_coder, false)
          or exists (
            select 1 from public.appeal_status_events ev
            join public.profiles erp on erp.id = ev.changed_by
            where ev.appeal_id = a.id
              and erp.certified_rcm_specialist = true
              and erp.cpc_certified_coder = true
          )
        )
      ) cert
    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
    left join profiles rp on rp.id = a.created_by
     left join allowed_by_code ac on ac.payer_id = d.payer_id and ac.cpt = cl.cpt
     left join allowed_by_payer ar on ar.payer_id = d.payer_id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
          and (d.appeal_deadline is null or d.appeal_deadline >= current_date))))
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' or b.dl < current_date then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl and b.cat <> 'eligibility', b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at,
    case when b.cat = 'timely_filing' or b.dl < current_date then null else round(b.ex * v_over, 2) end, v_over,
    b.mods, b.cert
  from base b order by b.dl nulls last, b.amt desc;
end $function$;

REVOKE EXECUTE ON FUNCTION public.appeal_workbench(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.appeal_workbench(uuid) TO authenticated, service_role;