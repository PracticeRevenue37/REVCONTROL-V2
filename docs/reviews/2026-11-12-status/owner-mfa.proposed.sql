-- REVIEW ONLY. Fresh, same-session TOTP requirement for owner-sensitive operations.
-- No profile role mutation, no global mandatory owner MFA, no change to normal reads/sign-in.
CREATE OR REPLACE FUNCTION public.security_require_owner_mfa()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM public.security_require_step_up();
 IF public.current_app_role()='practice_owner' AND NOT EXISTS(
  SELECT 1 FROM public.security_session_proofs
  WHERE session_id=nullif(auth.jwt()->>'session_id','')::uuid
  AND user_id=auth.uid() AND verification_method='mfa'
  AND verified_at>now()-interval '5 minutes'
 ) THEN
  RAISE EXCEPTION 'Complete two-step verification before creating API keys or exporting.' USING ERRCODE='42501';
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.security_require_owner_mfa() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.security_require_owner_mfa() TO authenticated;
-- The helper alone enforces NOTHING until callers are paired with it.
CREATE OR REPLACE FUNCTION public.appeal_status_export(p_org uuid)
 RETURNS TABLE(claim_ref text, payer text, carc text, category text, letter text, amount numeric, status text, appeal_deadline date, sent_at date, pending_at date, closed_at date, recovered_amount numeric, checklist_done text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.security_require_owner_mfa();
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
