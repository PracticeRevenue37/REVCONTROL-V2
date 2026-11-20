-- Proposal only. Apply only after backup, isolated testing and explicit approval.
DO $guard$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc
      WHERE oid = 'public.admin_org_list(text,text)'::regprocedure)
      IS DISTINCT FROM 'bb75f5c82cc4fb7ecb7a4b1b6922e601' THEN
    RAISE EXCEPTION 'Organizations list definition changed; refresh the proposal and undo';
  END IF;
END
$guard$;

CREATE OR REPLACE FUNCTION public.admin_org_list(p_search text DEFAULT NULL::text, p_status text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, name text, specialty text, lead_status text, is_client boolean, created_at timestamp with time zone, provider_count integer, headline_usd numeric, last_run_status text, coders text, sales_reps text, crm_lead_id text, utm_campaign text, is_test boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.current_app_role() = 'coder' then
    raise exception 'Organizations access is limited to admin and sales' using errcode = '42501';
  end if;
  return query
  select o.id, o.name, o.specialty, o.lead_status, coalesce(o.is_client, false), o.created_at, o.provider_count,
    (select (r.totals->>'headline_usd')::numeric from audit_runs r where r.org_id = o.id and r.tier = 1 and r.status = 'complete'
      order by r.finished_at desc nulls last limit 1),
    (select r.status::text from audit_runs r where r.org_id = o.id order by r.created_at desc limit 1),
    (select string_agg(p.full_name, ', ') from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id and a.assignment = 'coder'),
    (select string_agg(p.full_name, ', ') from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id and a.assignment = 'sales'),
    o.crm_lead_id, o.utm->>'utm_campaign', coalesce(o.is_test, false)
  from organizations o
  where not coalesce(o.is_internal, false) and public.internal_aal_ok()
    and public.current_app_role() in ('admin','sales') and public.is_member(o.id)
    and (p_search is null or o.name ilike '%' || p_search || '%')
    and (p_status is null or o.lead_status = p_status)
  order by o.created_at desc;
end;
$function$;