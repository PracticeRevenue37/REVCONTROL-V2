-- Security review 4 Nov 2026 (approved by Aliza): A8 and F#6 backup layer. Visitors read no table directly
-- (public pages use server routes and functions); only status_incidents keeps its visitor read rule.
do $$
declare t text;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p') and c.relname <> 'status_incidents' loop
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
revoke insert, update, delete, truncate, references, trigger on public.status_incidents from anon;
alter default privileges in schema public revoke all on tables from anon;

-- A8: trigger-only functions are never called directly.
revoke execute on function public.support_touch_ticket(), public.validate_provider(), public.audit_chain_insert() from public, anon, authenticated;
