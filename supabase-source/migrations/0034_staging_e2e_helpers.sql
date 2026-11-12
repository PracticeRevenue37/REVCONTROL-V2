-- Staging-only helper for the end-to-end tests (PRD 16.3). Refuses unless engine_settings 'env.is_staging' is true,
-- which is never set on production, and only for synthetic @example.test accounts. Callable by the service role only.
create or replace function public.staging_make_test_staff(p_user uuid, p_role app_role)
returns void language plpgsql security definer set search_path = public as $$
declare v_email text; v_internal uuid;
begin
  if coalesce((select value = 'true'::jsonb from engine_settings where key = 'env.is_staging'), false) is not true then
    raise exception 'Refused: staging-only helper';
  end if;
  if p_role not in ('admin','coder','sales') then raise exception 'Refused: staff roles only'; end if;
  select email into v_email from auth.users where id = p_user;
  if v_email is null or v_email !~ '^e2e-[a-z]+-[0-9a-f]+@example\.test$' then raise exception 'Refused: synthetic test accounts only'; end if;
  select id into v_internal from organizations where is_internal limit 1;
  if v_internal is null then raise exception 'Internal organization missing'; end if;
  insert into profiles (id, org_id, full_name, role) values (p_user, v_internal, 'E2E Synthetic Staff', p_role)
    on conflict (id) do update set org_id = excluded.org_id, role = excluded.role;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (null, v_internal, 'staging_make_test_staff', 'profiles', p_user);
end $$;
revoke all on function public.staging_make_test_staff(uuid, app_role) from public, anon, authenticated;
grant execute on function public.staging_make_test_staff(uuid, app_role) to service_role;