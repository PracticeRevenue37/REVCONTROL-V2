CREATE OR REPLACE FUNCTION public.sign_baa(p_signer_name text, p_signer_title text, p_baa_version text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.my_org_id();
  v_ip inet;
  v_id uuid;
begin
  if v_org is null or not public.is_org_owner(v_org) then
    raise exception 'Only the practice owner can sign the BAA';
  end if;
  if coalesce(trim(p_signer_name), '') = '' then
    raise exception 'Signer name is required';
  end if;
  if coalesce(trim(p_baa_version), '') = '' then
    raise exception 'BAA version is required';
  end if;
  if exists (select 1 from baa_agreements where org_id = v_org and baa_version = p_baa_version) then
    raise exception 'This BAA version is already signed';
  end if;

  begin
    v_ip := trim(split_part(
              coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''),
              ',', 1))::inet;
  exception when others then
    v_ip := null;
  end;

  insert into baa_agreements (org_id, baa_version, signer_id, signer_name, signer_title, signed_ip)
  values (v_org, p_baa_version, auth.uid(), trim(p_signer_name), nullif(trim(p_signer_title), ''), v_ip)
  returning id into v_id;

  update organizations set lead_status = 'baa_signed' where id = v_org;

  insert into audit_log (actor_id, org_id, action, entity, entity_id, ip)
  values (auth.uid(), v_org, 'sign_baa', 'baa_agreements', v_id, v_ip);

  return v_id;
end $function$
;
