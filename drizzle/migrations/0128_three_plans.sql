alter table public.organizations drop constraint organizations_plan_check;
alter table public.organizations add constraint organizations_plan_check check (plan in ('free','essentials','complete','monitoring'));
comment on constraint organizations_plan_check on public.organizations is 'monitoring is DEPRECATED: same as complete, kept for the unpublished live site';

create table public.plan_settings (
  plan text primary key check (plan in ('free','essentials','complete')),
  price_label text not null default 'Contact us',
  limits jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
grant select on public.plan_settings to anon, authenticated;
grant all on public.plan_settings to service_role;
alter table public.plan_settings enable row level security;
create policy plan_settings_read on public.plan_settings for select to anon, authenticated using (true);
insert into public.plan_settings (plan, price_label, limits) values
 ('free','Free','{"users":1,"chat_per_day":20}'),
 ('essentials','Contact us','{"users":3,"appeal_letters_month":20,"scrub_claims_month":500,"chat_per_day":100}'),
 ('complete','Contact us','{"users":null,"appeal_letters_month":null,"scrub_claims_month":null,"tier2_charts_quarter":20,"chat_per_day":200}');

create table public.plan_features (
  feature_key text primary key,
  label text not null,
  path_regex text,
  in_essentials boolean not null default false,
  in_complete boolean not null default true
);
grant select on public.plan_features to anon, authenticated;
grant all on public.plan_features to service_role;
alter table public.plan_features enable row level security;
create policy plan_features_read on public.plan_features for select to anon, authenticated using (true);
insert into public.plan_features values
 ('appeals','Appeals workbench and letters','^/(rpc/)?(appeals|appeal_status_events|appeal_(workbench|start|save_letter|set_attachment|set_status|status_export|group_rates|letter_source))$',true,true),
 ('claim_scrubber','Claim scrubber','^/(rpc/)?(scrub_[a-z_]+|register_scrub_file)$',true,true),
 ('recovery','Recovery ledger and ROI','^/(rpc/)?recovery_(ledger|events|list|summary|set_status|update|reconciliation)$',false,true),
 ('monitoring','Monthly monitoring, trends and alerts','^/(rpc/)?(monthly_metrics|monitoring_(alerts|set_alert_status))$',false,true),
 ('contracts','Payer contracts','^/(rpc/)?(payer_contracts|contract_(dashboard|save|activate|set_benchmark|health|import_localities|benchmark_status|calculate|line_calculations))$',false,true),
 ('connections','Automatic data connections','^/(rpc/)?(connections|sync_runs|connection_files|connection_(request|disconnect))$',false,true);

-- current caller's effective plan; staff = 'staff'
create or replace function public.plan_current() returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce((select case when p.role in ('coder','sales','admin') then 'staff'
                               when o.plan = 'monitoring' then 'complete' else o.plan end
                   from profiles p join organizations o on o.id = p.org_id where p.id = auth.uid()), 'free')
$$;
create or replace function public.plan_allows(p_feature text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select case public.plan_current() when 'staff' then true
    when 'essentials' then coalesce((select in_essentials from plan_features where feature_key = p_feature), false)
    when 'complete' then coalesce((select in_complete from plan_features where feature_key = p_feature), false)
    else false end
$$;
grant execute on function public.plan_current() to authenticated;
grant execute on function public.plan_allows(text) to authenticated;

-- kept for existing callers: any paid plan
create or replace function public.plan_paid_ok() returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.plan_current() in ('staff','essentials','complete')
$$;

create or replace function public.plan_pre_request() returns void language plpgsql stable set search_path to 'public' as $$
declare v_path text; v_feature text;
begin
  begin
    if current_user <> 'authenticated' then return; end if;
    v_path := coalesce(current_setting('request.path', true), '');
    select feature_key into v_feature from plan_features where path_regex is not null and v_path ~ path_regex limit 1;
    if v_feature is null then return; end if;
    if public.plan_allows(v_feature) then return; end if;
  exception when others then
    if v_feature is null then return; end if;
  end;
  raise exception 'PLAN_REQUIRED' using errcode = 'P0402', hint = 'Available on a higher plan';
end $$;

create or replace function public.admin_set_org_plan(p_org uuid, p_plan text) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.security_require_step_up();
  perform public.require_admin();
  if p_plan not in ('free','essentials','complete') then raise exception 'Unknown plan' using errcode = '22023'; end if;
  perform set_config('app.allow_plan', 'on', true);
  update organizations set plan = p_plan where id = p_org;
  if not found then raise exception 'Unknown organization'; end if;
  perform set_config('app.allow_plan', '', true);
  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), p_org, 'set_plan_' || p_plan, 'organizations', p_org);
end $$;

create or replace function public.admin_save_plan_settings(p_settings jsonb, p_features jsonb, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare r jsonb;
begin
  perform public.security_require_step_up();
  perform public.require_admin();
  if coalesce(length(trim(p_reason)), 0) < 3 then raise exception 'A reason is required' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_settings, '[]')) loop
    update plan_settings set price_label = left(r->>'price_label', 40), limits = coalesce(r->'limits', limits), updated_at = now()
    where plan = r->>'plan' and plan <> 'free';
    update plan_settings set limits = coalesce(r->'limits', limits), updated_at = now() where plan = r->>'plan' and plan = 'free';
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_features, '[]')) loop
    update plan_features set in_essentials = coalesce((r->>'in_essentials')::boolean, in_essentials),
                             in_complete = coalesce((r->>'in_complete')::boolean, in_complete)
    where feature_key = r->>'feature_key';
  end loop;
  insert into audit_log (actor_id, action, entity) values (auth.uid(), 'plan_settings_changed', 'plan_settings');
end $$;
revoke all on function public.admin_save_plan_settings(jsonb, jsonb, text) from public, anon;
grant execute on function public.admin_save_plan_settings(jsonb, jsonb, text) to authenticated;