-- PROPOSAL ONLY. NOT APPLIED. Not a numbered migration or deployment input.
-- Independent numeric-only paged export; no engine, calculation, table or RLS changes.
-- Unknown contract_safeguards flag fails OFF; no flag/settings row is written here.

CREATE FUNCTION public.contract_variance_export_page(
  p_org uuid,
  p_report uuid,
  p_after uuid DEFAULT NULL,
  p_limit integer DEFAULT 500
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_run uuid;
  v_latest uuid;
  v_rows jsonb;
  v_next uuid;
  v_more boolean;
  v_total bigint;
BEGIN
  IF auth.uid() IS NULL
     OR NOT coalesce(public.security_session_valid(), false)
     OR NOT coalesce(public.scrub_can_access(p_org), false)
     OR NOT coalesce(public.can_see_phi(p_org), false) THEN
    RAISE EXCEPTION 'CONTRACT_EXPORT_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  PERFORM public.security_require_step_up();
  IF NOT coalesce(public.plan_allows('contracts'), false) THEN
    RAISE EXCEPTION 'CONTRACT_EXPORT_PLAN_REQUIRED' USING ERRCODE = 'P0402';
  END IF;
  IF NOT coalesce(public.feature_enabled('contract_safeguards', p_org), false) THEN
    RAISE EXCEPTION 'CONTRACT_SAFEGUARDS_DISABLED' USING ERRCODE = '42501';
  END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'CONTRACT_EXPORT_PAGE_LIMIT' USING ERRCODE = '22023';
  END IF;

  -- Hold report withdrawal/republish changes until this page's read finishes.
  SELECT r.run_id INTO v_run
  FROM public.reports r
  WHERE r.id = p_report AND r.org_id = p_org
    AND r.published_at IS NOT NULL AND r.unpublished_at IS NULL
    AND r.hold_reason IS NULL
  FOR SHARE;
  IF v_run IS NULL THEN
    RAISE EXCEPTION 'CONTRACT_EXPORT_REPORT_UNAVAILABLE' USING ERRCODE = '42501';
  END IF;
  SELECT r.id INTO v_latest
  FROM public.reports r
  WHERE r.run_id = v_run AND r.org_id = p_org
  ORDER BY r.version DESC, r.id DESC LIMIT 1;
  IF v_latest IS DISTINCT FROM p_report THEN
    RAISE EXCEPTION 'CONTRACT_EXPORT_REPORT_SUPERSEDED' USING ERRCODE = '42501';
  END IF;
  IF p_after IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.contract_line_calculations c
    WHERE c.id = p_after AND c.org_id = p_org AND c.run_id = v_run AND c.flagged
  ) THEN
    RAISE EXCEPTION 'CONTRACT_EXPORT_CURSOR_INVALID' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_total
  FROM public.contract_line_calculations c
  WHERE c.org_id = p_org AND c.run_id = v_run AND c.flagged;

  WITH candidates AS (
    SELECT c.id, c.line_id, c.payer_id, c.cpt, c.dos, c.expected, c.allowed, c.variance
    FROM public.contract_line_calculations c
    WHERE c.org_id = p_org AND c.run_id = v_run AND c.flagged
      AND (p_after IS NULL OR c.id > p_after)
    ORDER BY c.id LIMIT p_limit + 1
  ), page AS (
    SELECT * FROM candidates ORDER BY id LIMIT p_limit
  )
  SELECT
    coalesce((SELECT jsonb_agg(jsonb_build_object(
      'claim_ref', '•••' || right(md5(line_id::text), 8),
      'payer_id', payer_id,
      'cpt', cpt,
      'month', to_char(dos, 'YYYY-MM'),
      'expected', expected,
      'allowed', allowed,
      'variance', variance
    ) ORDER BY id) FROM page), '[]'::jsonb),
    (SELECT id FROM page ORDER BY id DESC LIMIT 1),
    (SELECT count(*) > p_limit FROM candidates)
  INTO v_rows, v_next, v_more;

  -- Fixed action and object IDs only; existing audit-log hash-chain trigger applies.
  INSERT INTO public.audit_log(actor_id, org_id, action, entity, entity_id)
  VALUES (auth.uid(), p_org, 'export_contract_variance_page', 'reports', p_report);

  RETURN jsonb_build_object(
    'report_id', p_report,
    'rows', v_rows,
    'total_rows', v_total,
    'has_more', v_more,
    'next_cursor', CASE WHEN v_more THEN v_next ELSE NULL END,
    'complete', NOT v_more
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.contract_variance_export_page(uuid, uuid, uuid, integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.contract_variance_export_page(uuid, uuid, uuid, integer)
  TO authenticated;