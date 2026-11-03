CREATE TABLE IF NOT EXISTS public.ref_leie_staging (LIKE public.ref_leie);
CREATE INDEX IF NOT EXISTS ref_leie_staging_version_idx ON public.ref_leie_staging(version);
GRANT ALL ON public.ref_leie_staging TO service_role;
ALTER TABLE public.ref_leie_staging ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ref_datasets
  ADD COLUMN IF NOT EXISTS pending_version text,
  ADD COLUMN IF NOT EXISTS pending_offset integer,
  ADD COLUMN IF NOT EXISTS pending_total integer,
  ADD COLUMN IF NOT EXISTS started_at timestamptz;

-- Replaces the active OIG list in one transaction, only when the staged load is complete; drops exact repeats.
CREATE OR REPLACE FUNCTION public.leie_activate(p_version text, p_total integer)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
declare v_staged int; v_rows int;
begin
  select count(*) into v_staged from ref_leie_staging where version = p_version;
  if v_staged <> p_total then raise exception 'LEIE_INCOMPLETE % of %', v_staged, p_total; end if;
  delete from ref_leie where true;
  insert into ref_leie (last_name, first_name, mid_name, npi, dob, excl_type, excl_date, reinstate_date, state, version)
  select distinct on (last_name, first_name, mid_name, dob, npi, excl_date)
         last_name, first_name, mid_name, npi, dob, excl_type, excl_date, reinstate_date, state, version
    from ref_leie_staging where version = p_version
   order by last_name, first_name, mid_name, dob, npi, excl_date, reinstate_date nulls first;
  get diagnostics v_rows = row_count;
  delete from ref_leie_staging where true;
  update ref_datasets set version = p_version, row_count = v_rows, loaded_at = now(), status = 'ok', error = null,
         pending_version = null, pending_offset = null, pending_total = null where dataset = 'leie';
  return v_rows;
end $$;
REVOKE ALL ON FUNCTION public.leie_activate(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leie_activate(text, integer) TO service_role;

CREATE TABLE IF NOT EXISTS public.monitoring_no_data (
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  month date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, month)
);
GRANT SELECT ON public.monitoring_no_data TO authenticated;
GRANT ALL ON public.monitoring_no_data TO service_role;
ALTER TABLE public.monitoring_no_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No-data months readable by the practice and staff" ON public.monitoring_no_data
  FOR SELECT TO authenticated USING (public.is_member(org_id) OR public.can_manage_actions(org_id));

CREATE OR REPLACE FUNCTION public.monitoring_monthly_tick(p_today date DEFAULT CURRENT_DATE, p_org uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o record; v_month date := (date_trunc('month', p_today) - interval '1 month')::date; v_last timestamptz; v_prev uuid;
        v_run uuid; i int; out jsonb := '[]'; v_alerts int; v_admin text; v_label text;
begin
  for o in select id from organizations where plan = 'monitoring' and phi_purged_at is null and (p_org is null or id = p_org)
               and (not coalesce(is_test, false) or p_org = id) loop  -- Test practices only when deliberately named
    if exists (select 1 from audit_runs where org_id = o.id and monitoring_month = v_month) then continue; end if;
    -- no claims dated in the month: no audit; tell the practice (Trends) and admins once
    if not exists (select 1 from claims where org_id = o.id and dos >= v_month and dos < (v_month + interval '1 month')::date) then
      insert into monitoring_no_data (org_id, month) values (o.id, v_month) on conflict do nothing;
      if found then
        v_label := to_char(v_month, 'FMMonth YYYY');
        for v_admin in select * from admin_emails() loop
          perform queue_email(o.id, 'admin_alert', jsonb_build_object('title', 'No new data for ' || v_label,
            'message', 'A monitoring practice has no claims for ' || v_label || ', so no monthly audit was created.', 'path', '/admin'),
            'no-data:' || o.id || ':' || v_month || ':' || v_admin, v_admin);
        end loop;
      end if;
      out := out || jsonb_build_object('org_id', o.id, 'month', v_month, 'no_data', true);
      continue;
    end if;
    select max(created_at) into v_last from audit_runs where org_id = o.id and monitoring_month is not null;
    if not exists (select 1 from files where org_id = o.id and status = 'parsed' and created_at > coalesce(v_last, '-infinity'))
       and not exists (select 1 from sync_runs where org_id = o.id and coalesce(files,0) > 0 and finished_at > coalesce(v_last, '-infinity')) then
      continue;
    end if;
    select id into v_prev from audit_runs where org_id = o.id and tier = 1 order by created_at desc limit 1;
    insert into audit_runs (org_id, tier, status, period_start, period_end, monitoring_month, previous_run_id)
    values (o.id, 1, 'queued', v_month, (v_month + interval '1 month - 1 day')::date, v_month, v_prev)
    returning id into v_run;
    insert into engine_jobs (run_id, org_id, engine) select v_run, o.id, unnest(array['denials','ar','ncci','underpayment','em_distribution','modifiers','icd10','hygiene','specialty','exclusion','enrollment','workflow']);
    for i in 0..11 loop perform public.monitoring_compute_metrics(o.id, (v_month - make_interval(months => i))::date); end loop;
    v_alerts := public.monitoring_detect(o.id, v_month);
    out := out || jsonb_build_object('org_id', o.id, 'run_id', v_run, 'month', v_month, 'alerts', v_alerts);
  end loop;
  return out;
end $function$;