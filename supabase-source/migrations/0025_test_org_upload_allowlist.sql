alter table public.organizations add column if not exists is_test boolean not null default false;
comment on column public.organizations.is_test is 'Admin-only: test organization allowed to upload while real uploads are closed';

create or replace function public.guard_org_is_test() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.is_test is distinct from old.is_test and coalesce(current_setting('app.allow_is_test', true), '') <> 'on' then
    raise exception 'The test flag can only be changed by an admin from Admin settings' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists organizations_guard_is_test on public.organizations;
create trigger organizations_guard_is_test before update on public.organizations
  for each row execute function public.guard_org_is_test();

create or replace function public.admin_set_org_test(p_org uuid, p_is_test boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.security_require_step_up();
  perform public.require_admin();
  perform set_config('app.allow_is_test', 'on', true);
  update organizations set is_test = p_is_test where id = p_org;
  if not found then raise exception 'Unknown organization'; end if;
  perform set_config('app.allow_is_test', '', true);
  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), p_org, case when p_is_test then 'mark_test_org' else 'unmark_test_org' end, 'organizations', p_org);
end $$;
revoke execute on function public.admin_set_org_test(uuid, boolean) from public, anon;
grant execute on function public.admin_set_org_test(uuid, boolean) to authenticated;

create or replace function public.uploads_open() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value from engine_settings where key = 'uploads.accept_real') = 'true'::jsonb, false)
      or exists (select 1 from organizations where id = public.my_org_id() and is_test)
$$;