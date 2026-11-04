-- SAM.gov exclusions: daily public extract stored locally and matched in the database
-- (one SAM API call per day instead of one per person per audit).
create table if not exists public.ref_sam (
  last_name text, first_name text, mid_name text, npi text,
  excl_type text, excl_program text, agency text,
  active_date date, termination_date date, state text, sam_number text, version text
);
create index if not exists ref_sam_name_idx on public.ref_sam (public.norm_name(last_name), public.norm_name(first_name));
create index if not exists ref_sam_npi_idx on public.ref_sam (npi) where npi is not null;
create index if not exists ref_sam_version_idx on public.ref_sam (version);
alter table public.ref_sam enable row level security;
-- Reference list of federal exclusions: only admins read it directly; practices see results through exclusion_checks.
drop policy if exists ref_sam_admin_read on public.ref_sam;
create policy ref_sam_admin_read on public.ref_sam for select to authenticated using (public.is_admin());
revoke all on public.ref_sam from anon, authenticated;
grant select on public.ref_sam to authenticated;
grant all on public.ref_sam to service_role;

insert into public.ref_datasets (dataset, source, status)
values ('sam', 'SAM.gov Exclusions public extract (daily)', 'never')
on conflict (dataset) do update set source = excluded.source;

-- Daily list: next refresh is due the day after it was loaded (one day of grace before "overdue").
CREATE OR REPLACE FUNCTION public.ref_next_due(p_dataset text, p_loaded timestamptz)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  select case
    when p_loaded is null then null
    when p_dataset = 'sam' then (p_loaded::date + 2)
    when p_dataset = 'leie' then (date_trunc('month', p_loaded) + interval '1 month')::date
    when p_dataset in ('ncci_ptp','ncci_mue','carc_rarc','hcpcs','lcd') then (date_trunc('quarter', p_loaded) + interval '3 months')::date
    when p_dataset = 'mpfs' then (date_trunc('year', p_loaded) + case when extract(month from p_loaded) < 7 then interval '6 months' else interval '12 months' end)::date
    when p_dataset = 'em_benchmarks' then (date_trunc('year', p_loaded) + interval '1 year')::date
    when p_dataset = 'icd10' then (date_trunc('year', p_loaded - interval '9 months') + interval '1 year 9 months')::date
    else null end
$$;

-- Screens one audit run's providers and staff against the stored SAM list.
-- Same name/NPI rules as the OIG check; writes exclusion_checks rows with source SAM.
create or replace function public.screen_sam(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x record; s record; v_hit record; v_ver text; v_n int := 0;
begin
  select * into x from _run_ctx(p_run);
  select version into v_ver from ref_datasets where dataset = 'sam' and status <> 'never' and version is not null;
  if v_ver is null or not exists (select 1 from ref_sam where version = v_ver) then
    return jsonb_build_object('skipped', 'SAM list not loaded yet');
  end if;
  delete from exclusion_checks where run_id = p_run and source = 'SAM';
  for s in
    select 'provider' as t, p.id, p.full_name as name, nullif(trim(p.npi), '') as npi,
           (split_person_name(p.full_name)).first_name as fn, (split_person_name(p.full_name)).last_name as ln
    from providers p where p.org_id = x.org and coalesce(p.active, true)
    union all
    select 'staff', r.id, r.first_name || ' ' || r.last_name, nullif(trim(r.npi), ''),
           norm_name(r.first_name), norm_name(r.last_name)
    from staff_roster r where r.org_id = x.org
  loop
    v_n := v_n + 1;
    v_hit := null;
    select l.*, (s.npi is not null and l.npi = s.npi) as npi_match into v_hit
    from ref_sam l
    where l.version = v_ver
      and (norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
           or (s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'))
      and (l.termination_date is null or l.termination_date > current_date)
    order by (s.npi is not null and l.npi = s.npi) desc limit 1;
    insert into exclusion_checks (run_id, org_id, subject_type, subject_id, subject_name, subject_npi, source, result,
                                  matched_record, data_version)
    values (p_run, x.org, s.t, s.id, s.name, s.npi, 'SAM',
      case when v_hit is null then 'clear'
           when v_hit.npi_match and norm_name(v_hit.last_name) = s.ln then 'confirmed_match'
           else 'possible_match' end,
      case when v_hit is null then null else jsonb_build_object('last_name', v_hit.last_name, 'first_name', v_hit.first_name,
        'mid_name', v_hit.mid_name, 'npi', v_hit.npi, 'excl_type', v_hit.excl_type, 'excl_date', v_hit.active_date,
        'termination_date', v_hit.termination_date, 'agency', v_hit.agency, 'program', v_hit.excl_program,
        'state', v_hit.state, 'sam_number', v_hit.sam_number) end,
      v_ver);
  end loop;
  return jsonb_build_object('screened', v_n, 'version', v_ver);
end $$;
revoke all on function public.screen_sam(uuid) from public, anon, authenticated;
grant execute on function public.screen_sam(uuid) to service_role;

-- Daily SAM reload at 15:30 UTC (the extract for the day is normally posted by then).
select cron.schedule('daily-sam', '30 15 * * *', $cron$ select public.call_app_job('daily-sam') $cron$);
