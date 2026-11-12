-- Security review 4 Nov 2026 (approved by Aliza): A1, C, D, F#1, F#2, F#3. No audit engine rules or dollar math changed.

-- A1: line-level data quality = the practice itself, admins, and coders assigned to that practice (session + two-step).
create or replace function public.dq_can_read(p_org uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select auth.role() = 'service_role'
    or coalesce(current_setting('app.dq_summary_org', true), '') = p_org::text
    or (public.security_session_valid() and (
         public.is_practice_user(p_org)
         or public.is_admin()
         or (public.current_app_role() = 'coder' and public.internal_aal_ok()
             and exists (select 1 from public.org_assignments a where a.user_id = auth.uid() and a.org_id = p_org and a.assignment = 'coder'))))
$$;
-- A1: score and counts only = the same people plus sales (session + two-step).
create or replace function public.dq_can_read_summary(p_org uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.dq_can_read(p_org) or (public.current_app_role() = 'sales' and public.internal_aal_ok())
$$;
revoke execute on function public.dq_can_read_summary(uuid) from public, anon;
grant execute on function public.dq_can_read_summary(uuid) to authenticated, service_role;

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
  WITH d AS (SELECT * FROM public.data_quality_issues(p_org))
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

-- A1: snapshot writer = server or admin only.
create or replace function public.record_run_data_quality(p_run uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
DECLARE o uuid; existing jsonb; dq jsonb;
BEGIN
  SELECT org_id, data_quality INTO o, existing FROM audit_runs WHERE id = p_run;
  IF o IS NULL OR NOT (auth.role() = 'service_role' OR public.is_admin()) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  IF existing IS NOT NULL THEN RETURN existing; END IF;
  dq := public.data_quality_report(o);
  UPDATE audit_runs SET data_quality = dq WHERE id = p_run AND data_quality IS NULL;
  RETURN dq;
END $function$;

-- F#1: only the practice, its assigned staff, admins, sales and the server may ask whether a month is published.
create or replace function public.monitoring_month_published(p_org uuid, p_month date) returns boolean language sql stable security definer set search_path to 'public' as $$
  select (auth.role() = 'service_role' or public.is_member(p_org) or public.can_manage_actions(p_org)
          or (public.current_app_role() = 'sales' and public.internal_aal_ok()))
     and exists (select 1 from audit_runs ar join reports rp on rp.run_id = ar.id
                  where ar.org_id = p_org and ar.monitoring_month = date_trunc('month', p_month)::date
                    and rp.published_at is not null and rp.unpublished_at is null)
$$;

-- C: sales see alerts only for published months, like the practice.
drop policy if exists "Alerts readable by staff now, practice after publish" on public.monitoring_alerts;
create policy "Alerts readable by staff now, practice after publish" on public.monitoring_alerts for select to authenticated
  using ((public.can_manage_actions(org_id) and not public.is_practice_user(org_id))
      or ((public.current_app_role() = 'sales' or public.is_practice_user(org_id)) and public.monitoring_month_published(org_id, month)));

-- F#2: engine settings lookup is server/engine only (all 21 callers are security definer functions; no screen calls it).
revoke execute on function public.get_setting(text, numeric) from public, anon, authenticated;
grant execute on function public.get_setting(text, numeric) to service_role;

-- F#3: users may change only a ticket's status.
revoke update on public.support_tickets from anon, authenticated;
grant update (status) on public.support_tickets to authenticated;

-- D: users may change only their own name and phone.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
