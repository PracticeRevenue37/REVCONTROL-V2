-- 0184_payer_type_override_and_backfill.sql
-- Apply only after backup + explicit go. Preserves existing RLS, audit math, and Summit payer_types.

CREATE OR REPLACE FUNCTION public.set_payer_type(p_payer uuid, p_payer_type text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  o uuid;
  v_type text := lower(btrim(coalesce(p_payer_type, '')));
  v_fc text;
BEGIN
  IF NOT public.security_session_valid() THEN
    RAISE EXCEPTION 'Please sign in again.' USING ERRCODE = '42501';
  END IF;
  SELECT org_id INTO o FROM public.payers WHERE id = p_payer;
  IF o IS NULL OR NOT (public.is_org_owner(o) OR public.is_admin()) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF v_type NOT IN ('medicare','medicare_advantage','medicaid','medicaid_mco','commercial','workers_comp','self_pay','other') THEN
    RAISE EXCEPTION 'Choose a valid payer type';
  END IF;

  v_fc := CASE v_type
    WHEN 'medicare' THEN 'Medicare'
    WHEN 'medicare_advantage' THEN 'Medicare Advantage'
    WHEN 'medicaid' THEN 'Medicaid'
    WHEN 'medicaid_mco' THEN 'Medicaid MCO'
    WHEN 'commercial' THEN 'Commercial'
    WHEN 'workers_comp' THEN 'Workers'' Compensation'
    WHEN 'self_pay' THEN 'Self-Pay'
    ELSE 'Other'
  END;

  UPDATE public.payers
     SET payer_type = v_type,
         financial_class = CASE
           WHEN financial_class IS NULL OR financial_class = 'Other' OR payer_type IS DISTINCT FROM v_type THEN v_fc
           ELSE financial_class
         END
   WHERE id = p_payer;

  INSERT INTO public.audit_log(actor_id, org_id, action, entity, entity_id)
  VALUES (auth.uid(), o, 'set_payer_type', 'payers', p_payer);
END $function$;

REVOKE ALL ON FUNCTION public.set_payer_type(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_payer_type(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.confirm_payer_mapping(p_payer uuid, p_standard text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  o uuid;
  v_std text := btrim(p_standard);
  v_inferred_type text;
  v_inferred_fc text;
BEGIN
  SELECT org_id INTO o FROM payers WHERE id = p_payer;
  IF o IS NULL OR NOT (public.is_org_owner(o) OR public.is_admin()) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF v_std IS NULL OR length(v_std) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'Choose a payer name';
  END IF;

  v_inferred_type := CASE
    WHEN lower(v_std) ~ '(medicare advantage|aarp|gold plus|mapd|d-snp)' THEN 'medicare_advantage'
    WHEN lower(v_std) = 'medicare' THEN 'medicare'
    WHEN lower(v_std) = 'medicaid' THEN 'medicaid'
    WHEN lower(v_std) = 'molina healthcare' THEN 'medicaid_mco'
    WHEN lower(v_std) = 'self-pay' THEN 'self_pay'
    WHEN lower(v_std) ~ '^workers.? compensation$' THEN 'workers_comp'
    WHEN lower(v_std) IN (
      'aetna','blue cross blue shield','centene / ambetter','cigna',
      'kaiser permanente','other commercial','unitedhealthcare'
    ) THEN 'commercial'
    ELSE NULL
  END;

  v_inferred_fc := CASE v_inferred_type
    WHEN 'medicare_advantage' THEN 'Medicare Advantage'
    WHEN 'medicare' THEN 'Medicare'
    WHEN 'medicaid' THEN 'Medicaid'
    WHEN 'medicaid_mco' THEN 'Medicaid MCO'
    WHEN 'self_pay' THEN 'Self-Pay'
    WHEN 'workers_comp' THEN 'Workers'' Compensation'
    WHEN 'commercial' THEN CASE WHEN lower(v_std) = 'blue cross blue shield' THEN 'Blue Cross / Blue Shield' ELSE 'Commercial' END
    ELSE NULL
  END;

  UPDATE payers
     SET standard_name = v_std,
         standard_confirmed = true,
         confirmed = true,
         payer_type = CASE
           WHEN (payer_type IS NULL OR payer_type = 'other') AND v_inferred_type IS NOT NULL THEN v_inferred_type
           ELSE payer_type
         END,
         financial_class = CASE
           WHEN (financial_class IS NULL OR financial_class = 'Other') AND v_inferred_fc IS NOT NULL THEN v_inferred_fc
           ELSE financial_class
         END
   WHERE id = p_payer;

  INSERT INTO audit_log(actor_id, org_id, action, entity, entity_id)
  VALUES (auth.uid(), o, 'confirm_payer_mapping', 'payers', p_payer);
END $function$;

REVOKE ALL ON FUNCTION public.confirm_payer_mapping(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_payer_mapping(uuid, text) TO authenticated, service_role;

-- Backfill existing payers whose payer_type is missing/'other'
UPDATE public.payers
   SET payer_type = CASE
     WHEN concat_ws(' ', name, standard_name) ~* '(medicare advantage|aarp|gold plus|mapd|d-snp)' THEN 'medicare_advantage'
     WHEN upper(coalesce(financial_class, '')) IN ('MC', 'MEDICAID') OR lower(coalesce(standard_name, '')) = 'medicaid'
          OR name ~* '\m(medicaid|medi-cal|masshealth|ahcccs|tenncare)\M' THEN 'medicaid'
     WHEN upper(coalesce(financial_class, '')) IN ('MA', 'MB', 'MEDICARE', 'MEDICARE PART A', 'MEDICARE PART B')
          OR lower(coalesce(standard_name, '')) = 'medicare' THEN 'medicare'
     WHEN upper(coalesce(financial_class, '')) IN ('16', 'MEDICARE ADVANTAGE') THEN 'medicare_advantage'
     WHEN upper(coalesce(financial_class, '')) IN ('WC', 'WORKERS'' COMPENSATION')
          OR lower(coalesce(standard_name, '')) ~ '^workers.? compensation$' THEN 'workers_comp'
     WHEN upper(coalesce(financial_class, '')) IN ('09', 'SELF-PAY')
          OR lower(coalesce(standard_name, '')) = 'self-pay'
          OR name ~* '(self.?pay|patient\s*(pay|balance|resp)|private\s*pay)' THEN 'self_pay'
     WHEN lower(coalesce(standard_name, '')) = 'molina healthcare' THEN 'medicaid_mco'
     WHEN upper(coalesce(financial_class, '')) IN ('BL','CI','HM','12','13','14','15','COMMERCIAL','BLUE CROSS / BLUE SHIELD','PPO','HMO','POS','EPO')
          OR lower(coalesce(standard_name, '')) IN (
            'aetna','blue cross blue shield','centene / ambetter','cigna',
            'kaiser permanente','other commercial','unitedhealthcare'
          ) THEN 'commercial'
     ELSE payer_type
   END
 WHERE payer_type IS NULL OR payer_type = 'other';

-- Backfill display financial_class where still NULL
UPDATE public.payers
   SET financial_class = CASE
     WHEN payer_type = 'medicare_advantage' THEN 'Medicare Advantage'
     WHEN payer_type = 'medicare' AND name ~* 'part\s*b' THEN 'Medicare Part B'
     WHEN payer_type = 'medicare' THEN 'Medicare'
     WHEN payer_type = 'medicaid_mco' THEN 'Medicaid MCO'
     WHEN payer_type = 'medicaid' THEN 'Medicaid'
     WHEN payer_type = 'workers_comp' THEN 'Workers'' Compensation'
     WHEN payer_type = 'self_pay' THEN 'Self-Pay'
     WHEN payer_type = 'commercial' AND (name ~* '(blue\s*cross|blue\s*shield|\mbcbs\M)' OR lower(coalesce(standard_name, '')) = 'blue cross blue shield')
       THEN 'Blue Cross / Blue Shield'
     WHEN payer_type = 'commercial' THEN 'Commercial'
     ELSE financial_class
   END
 WHERE financial_class IS NULL;
