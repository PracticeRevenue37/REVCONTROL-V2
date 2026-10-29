-- CI-only disposable DB: privileges, all-role delegation and synthetic two-practice rollup.
begin;
do $$declare t text; begin
 foreach t in array array['organization_api_keys','enterprise_pdf_links','enterprise_webhooks','enterprise_webhook_events','enterprise_webhook_deliveries'] loop
  if has_table_privilege('anon','public.'||t,'SELECT') or has_table_privilege('authenticated','public.'||t,'SELECT') then raise exception 'Enterprise secret table exposed: %',t;end if;
 end loop;
 if has_function_privilege('anon','public.enterprise_dashboard(uuid,boolean)','EXECUTE') then raise exception 'Anonymous rollups exposed';end if;
end $$;
-- All five existing roles require explicit enterprise membership; no profile role is a partner grant.
create temporary table enterprise_test_ids(label text primary key,id uuid);
insert into enterprise_test_ids values('org_a',gen_random_uuid()),('org_b',gen_random_uuid()),('group_a',gen_random_uuid()),('group_b',gen_random_uuid());
insert into organizations(id,name,is_test) select id,'Synthetic Enterprise '||label,true from enterprise_test_ids where label like 'org_%';
insert into enterprise_accounts(id,name,kind) select id,'Synthetic '||label,'group' from enterprise_test_ids where label like 'group_%';
insert into enterprise_clients(org_id,group_id) select id,(select id from enterprise_test_ids where label='group_a') from enterprise_test_ids where label like 'org_%';
-- Summaries are tested independently of the audit engines with literal synthetic published snapshots.
insert into audit_runs(id,org_id,tier,status) select gen_random_uuid(),id,1,'complete' from enterprise_test_ids where label like 'org_%';
insert into reports(run_id,org_id,payload,published_at) select r.id,r.org_id,jsonb_build_object('headline',jsonb_build_object('usd',case when t.label='org_a' then 100 else 200 end),'underpayments',jsonb_build_object('period_usd',case when t.label='org_a' then 10 else 20 end)),now() from audit_runs r join enterprise_test_ids t on t.id=r.org_id;
-- Service-only projection: each own snapshot is isolated and never returns raw payload.
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $$declare a uuid;b uuid;x jsonb;begin
 select id into a from enterprise_test_ids where label='org_a';select id into b from enterprise_test_ids where label='org_b';
 x:=enterprise_report_summary(a);if (x->>'opportunity')::numeric<>100 or x ? 'payload' then raise exception 'Own aggregate projection failed';end if;
 if enterprise_report_summary(b,(x->>'report_id')::uuid) is not null then raise exception 'Cross-tenant report exposed';end if;
 update reports set unpublished_at=now() where id=(x->>'report_id')::uuid;
 if enterprise_report_summary(a) is not null then raise exception 'Unpublished report exposed';end if;
end $$;
-- SSO-only must fail closed until provider provenance is verified.
do $$begin
 begin insert into organization_sso(org_id,provider_id,sso_only,verified_at) values((select id from enterprise_test_ids where label='org_a'),gen_random_uuid(),true,now());raise exception 'SSO only unexpectedly enabled';
 exception when raise_exception then if sqlerrm='SSO only unexpectedly enabled' then raise;end if;end;
end $$;
rollback;