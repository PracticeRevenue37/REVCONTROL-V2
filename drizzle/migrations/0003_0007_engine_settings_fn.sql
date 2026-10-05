alter table engine_jobs add column if not exists metrics jsonb;

create or replace function public.get_setting(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from engine_settings where key = p_key), p_default)
$$;