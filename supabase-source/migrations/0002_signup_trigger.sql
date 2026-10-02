-- =====================================================================
-- Migration 0002: on self-signup, create the practice (organization)
-- and the user's profile automatically.   (PRD Journey A, steps 1-3)
--
-- The Lovable signup form passes these fields in options.data:
--   full_name, phone, practice_name, specialty, provider_count,
--   pm_system, utm (object), terms_accepted (bool), contact_consent (bool),
--   contact_consent_text
-- Users created WITHOUT practice_name (internal staff, invited users)
-- are skipped here and handled separately.
-- =====================================================================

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
