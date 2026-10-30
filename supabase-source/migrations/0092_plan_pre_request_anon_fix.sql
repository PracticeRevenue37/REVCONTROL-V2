-- Signed-out requests must never reach the plan lookup.
grant execute on function public.plan_paid_ok() to anon;
create or replace function public.plan_pre_request() returns void
language plpgsql stable set search_path = public as $$
begin
  if current_user <> 'authenticated' then return; end if;
  if coalesce(current_setting('request.path', true), '') !~ '^/(rpc/)?(appeals|appeal_status_events|appeal_(workbench|start|save_letter|set_attachment|set_status|status_export|group_rates|letter_source)|recovery_(ledger|events|list|summary|set_status|update|reconciliation)|monthly_metrics|monitoring_(alerts|set_alert_status)|scrub_[a-z_]+|register_scrub_file|payer_contracts|contract_(dashboard|save|activate|set_benchmark|health|import_localities|benchmark_status|calculate|line_calculations)|connections|sync_runs|connection_files|connection_(request|disconnect))$' then return; end if;
  if not public.plan_paid_ok() then
    raise exception 'PLAN_REQUIRED' using errcode = 'P0402', hint = 'Available on the Monitoring plan';
  end if;
end $$;
