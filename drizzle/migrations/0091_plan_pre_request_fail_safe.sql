-- Fail safe: an unexpected error inside the plan check never blocks public pages or sign-in.
-- Non-paid paths always pass; on paid paths an internal error refuses (fail closed) instead of failing the whole API.
create or replace function public.plan_pre_request() returns void
language plpgsql stable set search_path = public as $$
declare v_paid_path boolean := false;
begin
  begin
    if current_user <> 'authenticated' then return; end if;
    v_paid_path := coalesce(current_setting('request.path', true), '') ~ '^/(rpc/)?(appeals|appeal_status_events|appeal_(workbench|start|save_letter|set_attachment|set_status|status_export|group_rates|letter_source)|recovery_(ledger|events|list|summary|set_status|update|reconciliation)|monthly_metrics|monitoring_(alerts|set_alert_status)|scrub_[a-z_]+|register_scrub_file|payer_contracts|contract_(dashboard|save|activate|set_benchmark|health|import_localities|benchmark_status|calculate|line_calculations)|connections|sync_runs|connection_files|connection_(request|disconnect))$';
    if not v_paid_path then return; end if;
    if public.plan_paid_ok() then return; end if;
  exception when others then
    if not v_paid_path then return; end if;
  end;
  raise exception 'PLAN_REQUIRED' using errcode = 'P0402', hint = 'Available on the Monitoring plan';
end $$;
grant execute on function public.plan_pre_request() to anon, authenticated, service_role;
