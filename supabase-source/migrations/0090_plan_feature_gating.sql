-- Plan-based feature access. Free practices cannot read or call Monitoring features through the Data API;
-- staff (admin, coder, sales) always can. Background collection (triggers, publish, workers) is unaffected.
create or replace function public.plan_paid_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.role in ('coder','sales','admin') or o.plan = 'monitoring'
                   from profiles p join organizations o on o.id = p.org_id where p.id = auth.uid()), false)
$$;
revoke execute on function public.plan_paid_ok() from public, anon;
grant execute on function public.plan_paid_ok() to authenticated, service_role;

-- Runs before every Data API request; only signed-in users on paid paths are checked.
create or replace function public.plan_pre_request() returns void
language plpgsql stable set search_path = public as $$
begin
  if current_user = 'authenticated'
     and coalesce(current_setting('request.path', true), '') ~ '^/(rpc/)?(appeals|appeal_status_events|appeal_(workbench|start|save_letter|set_attachment|set_status|status_export|group_rates|letter_source)|recovery_(ledger|events|list|summary|set_status|update|reconciliation)|monthly_metrics|monitoring_(alerts|set_alert_status)|scrub_[a-z_]+|register_scrub_file|payer_contracts|contract_(dashboard|save|activate|set_benchmark|health|import_localities|benchmark_status|calculate|line_calculations)|connections|sync_runs|connection_files|connection_(request|disconnect))$'
     and not public.plan_paid_ok() then
    raise exception 'PLAN_REQUIRED' using errcode = 'P0402', hint = 'Available on the Monitoring plan';
  end if;
end $$;
grant execute on function public.plan_pre_request() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.plan_pre_request';
notify pgrst, 'reload config';

-- Expose the practice's plan to the portal (unchanged otherwise).
create or replace function public.my_context() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('user_id', p.id, 'full_name', p.full_name, 'role', p.role, 'org_id', p.org_id,
    'org_name', o.name, 'is_internal', coalesce(o.is_internal, false),
    'mfa_required', p.role in ('coder','sales','admin')
                    and coalesce((select value #>> '{}' from engine_settings where key = 'security.require_mfa_internal'), 'true') = 'true',
    'aal', coalesce(auth.jwt()->>'aal', 'aal1'), 'plan', o.plan, 'is_test', coalesce(o.is_test, false))
  from profiles p join organizations o on o.id = p.org_id where p.id = auth.uid()
$$;
