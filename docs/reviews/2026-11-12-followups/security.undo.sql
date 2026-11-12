-- REVIEW ONLY. Live definition/ACL capture 12 Nov 2026 ~09:25 UTC. Recapture before execution.

-- security_session_valid: acc9c906f84260e7a6c2483d283be22f
CREATE OR REPLACE FUNCTION public.security_session_valid()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=nullif(auth.jwt()->>'session_id','')::uuid AND s.user_id=auth.uid() AND s.created_at>now()-interval '12 hours' AND (s.not_after IS NULL OR s.not_after>now()) AND NOT EXISTS(SELECT 1 FROM security_revoked_sessions r WHERE r.session_id=s.id));
$function$;
ALTER FUNCTION public.security_session_valid() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.security_session_valid() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.security_session_valid() TO postgres;
GRANT EXECUTE ON FUNCTION public.security_session_valid() TO authenticated;
GRANT EXECUTE ON FUNCTION public.security_session_valid() TO service_role;

-- security_require_step_up: af84a62fa73d365bd6631ed37320debe
CREATE OR REPLACE FUNCTION public.security_require_step_up()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN
 IF NOT public.security_session_valid() OR NOT EXISTS(SELECT 1 FROM security_session_proofs WHERE session_id=nullif(auth.jwt()->>'session_id','')::uuid AND user_id=auth.uid() AND verified_at>now()-interval '5 minutes') THEN RAISE EXCEPTION 'Please verify your identity again.' USING ERRCODE='42501'; END IF;
END $function$;
ALTER FUNCTION public.security_require_step_up() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.security_require_step_up() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.security_require_step_up() TO postgres;
GRANT EXECUTE ON FUNCTION public.security_require_step_up() TO authenticated;
GRANT EXECUTE ON FUNCTION public.security_require_step_up() TO service_role;

-- appeal_status_export: 55f4b8cfdc06477161535035c4d799b6
CREATE OR REPLACE FUNCTION public.appeal_status_export(p_org uuid)
 RETURNS TABLE(claim_ref text, payer text, carc text, category text, letter text, amount numeric, status text, appeal_deadline date, sent_at date, pending_at date, closed_at date, recovered_amount numeric, checklist_done text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), p_org, 'export_appeal_statuses', 'organizations', p_org);
  return query
  select case when c.claim_number is null then null else '••' || right(c.claim_number, 4) end, coalesce(py.name, 'Unknown payer'), d.carc,
    coalesce(d.category, 'other'),
    case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end,
    coalesce(d.denied_amount, cl.charge), coalesce(a.status, 'not_started'), d.appeal_deadline, a.sent_at, a.pending_at,
    a.closed_at, a.recovered_amount,
    case when a.id is null then null else (select count(*) filter (where (e->>'done')::boolean) || ' of ' || count(*) from jsonb_array_elements(a.attachments) e) end
  from denials d join claim_lines cl on cl.id = d.claim_line_id join claims c on c.id = cl.claim_id
  left join payers py on py.id = d.payer_id
  left join appeals a on a.denial_id = d.id
  where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
        and (d.appeal_deadline is null or d.appeal_deadline >= current_date)))
  order by d.appeal_deadline nulls last;
end $function$;
ALTER FUNCTION public.appeal_status_export(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.appeal_status_export(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.appeal_status_export(uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.appeal_status_export(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.appeal_status_export(uuid) TO service_role;
