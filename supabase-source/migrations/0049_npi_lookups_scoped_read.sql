drop policy if exists npi_lookups_read on public.npi_lookups;
create policy npi_lookups_read_practice on public.npi_lookups for select to authenticated
  using (
    public.current_app_role() in ('practice_owner','practice_member')
    and (
      exists (select 1 from public.providers pr join public.profiles p on p.org_id = pr.org_id
              where p.id = auth.uid() and pr.npi = npi_lookups.npi)
      or exists (select 1 from public.organizations o join public.profiles p on p.org_id = o.id
                 where p.id = auth.uid() and o.group_npi = npi_lookups.npi)
    )
  );
create policy npi_lookups_read_staff on public.npi_lookups for select to authenticated
  using (public.current_app_role() in ('coder','sales','admin') and public.internal_aal_ok());
grant select on public.npi_lookups to authenticated;
grant all on public.npi_lookups to service_role;