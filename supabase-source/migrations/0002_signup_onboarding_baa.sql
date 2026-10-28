create or replace function public.handle_new_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  new_org_id uuid;
begin
  if coalesce(meta->>'practice_name', '') = '' then
    return new;
  end if;

  insert into organizations (
    name, specialty, pm_system, provider_count, utm, lead_status,
    terms_accepted_at, contact_consent, contact_consent_text, contact_consent_at
  ) values (
    meta->>'practice_name',
    meta->>'specialty',
    meta->>'pm_system',
    nullif(meta->>'provider_count', '')::int,
    meta->'utm',
    'signed_up',
    case when (meta->>'terms_accepted')::boolean then now() end,
    coalesce((meta->>'contact_consent')::boolean, false),
    meta->>'contact_consent_text',
    case when (meta->>'contact_consent')::boolean then now() end
  )
  returning id into new_org_id;

  insert into profiles (id, org_id, full_name, phone, role)
  values (new.id, new_org_id, meta->>'full_name', meta->>'phone', 'practice_owner');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_signup();

create or replace function public.my_org_id() returns uuid
language sql stable security definer set search_path = public as $$
  select org_id from profiles where id = auth.uid()
$$;

create or replace function public.update_practice_profile(
  p_group_npi text,
  p_tax_id_last4 text,
  p_specialty text,
  p_pm_system text,
  p_timezone text
) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.my_org_id();
begin
  if v_org is null or not public.is_org_owner(v_org) then
    raise exception 'Only the practice owner can update the practice profile';
  end if;
  if p_group_npi is not null and p_group_npi !~ '^\d{10}$' then
    raise exception 'Group NPI must be exactly 10 digits';
  end if;
  if p_tax_id_last4 is not null and p_tax_id_last4 !~ '^\d{4}$' then
    raise exception 'Tax ID last 4 must be exactly 4 digits';
  end if;

  update organizations set
    group_npi    = coalesce(p_group_npi, group_npi),
    tax_id_last4 = coalesce(p_tax_id_last4, tax_id_last4),
    specialty    = coalesce(p_specialty, specialty),
    pm_system    = coalesce(p_pm_system, pm_system),
    timezone     = coalesce(p_timezone, timezone)
  where id = v_org;
end $$;

create or replace function public.has_signed_baa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from baa_agreements where org_id = public.my_org_id())
$$;

create or replace function public.sign_baa(
  p_signer_name text,
  p_signer_title text,
  p_baa_version text
) returns uuid
language plpgsql security definer set search_path = public as $$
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
end $$;

create or replace function public.onboarding_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'profile',       (select group_npi is not null and tax_id_last4 is not null
                        from organizations where id = public.my_org_id()),
    'locations',     exists (select 1 from locations where org_id = public.my_org_id()),
    'providers',     exists (select 1 from providers where org_id = public.my_org_id()),
    'payers',        exists (select 1 from payers    where org_id = public.my_org_id()),
    'baa',           public.has_signed_baa(),
    'questionnaire', exists (select 1 from questionnaire_responses where org_id = public.my_org_id())
  )
$$;

create policy payers_owner_write on payers for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

revoke all on function public.update_practice_profile(text,text,text,text,text) from public, anon;
revoke all on function public.sign_baa(text,text,text) from public, anon;
revoke all on function public.has_signed_baa() from public, anon;
revoke all on function public.onboarding_status() from public, anon;
revoke all on function public.my_org_id() from public, anon;
grant execute on function public.update_practice_profile(text,text,text,text,text) to authenticated;
grant execute on function public.sign_baa(text,text,text) to authenticated;
grant execute on function public.has_signed_baa() to authenticated;
grant execute on function public.onboarding_status() to authenticated;
grant execute on function public.my_org_id() to authenticated;