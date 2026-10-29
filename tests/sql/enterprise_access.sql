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
insert into enterprise_test_ids select r,gen_random_uuid() from unnest(array['practice_owner','practice_member','coder','sales','admin'])r;
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) select id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',id||'@synthetic.invalid','',now(),jsonb_build_object('practice_name','Synthetic Enterprise User'),now(),now() from enterprise_test_ids where label in ('practice_owner','practice_member','coder','sales','admin');
update profiles p set role=t.label::app_role from enterprise_test_ids t where p.id=t.id;
create temporary table enterprise_test_sessions(user_id uuid,id uuid);
insert into enterprise_test_sessions select id,gen_random_uuid() from enterprise_test_ids where label in ('practice_owner','practice_member','coder','sales','admin');
insert into auth.sessions(id,user_id,created_at,updated_at,aal) select id,user_id,now(),now(),'aal2' from enterprise_test_sessions;
insert into enterprise_memberships(account_id,user_id,role) select (select id from enterprise_test_ids where label='group_a'),id,'viewer' from enterprise_test_ids where label in ('practice_owner','practice_member','coder','sales');
grant select on enterprise_test_ids,enterprise_test_sessions to authenticated;
-- Summaries are tested independently of the audit engines with literal synthetic published snapshots.
insert into audit_runs(id,org_id,tier,status) select gen_random_uuid(),id,1,'complete' from enterprise_test_ids where label like 'org_%';
insert into reports(run_id,org_id,payload,published_at) select r.id,r.org_id,jsonb_build_object('headline',jsonb_build_object('usd',case when t.label='org_a' then 100 else 200 end),'underpayments',jsonb_build_object('period_usd',case when t.label='org_a' then 10 else 20 end)),now() from audit_runs r join enterprise_test_ids t on t.id=r.org_id;
do $$declare u record;x jsonb;g uuid;other uuid;begin
 select id into g from enterprise_test_ids where label='group_a';select id into other from enterprise_test_ids where label='group_b';
 for u in select t.id,t.label,s.id session from enterprise_test_ids t join enterprise_test_sessions s on s.user_id=t.id loop
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',u.id,'session_id',u.session,'aal','aal2')::text,true);
 x:=enterprise_dashboard(g,true);
 if (x->>'practices')::int<>2 or (x->>'opportunity')::numeric<>300 or (x->>'underpayments')::numeric<>30 then raise exception 'Two-practice rollup failed for %',u.label;end if;
 if (enterprise_dashboard(g,false)->>'practices')::int<>0 then raise exception 'Test practices included by default';end if;
 if u.label<>'admin' then
 if enterprise_member(other) then raise exception 'Cross-group membership leak';end if;
 if is_member((select id from enterprise_test_ids where label='org_a')) then raise exception 'Summary delegation widened PHI membership';end if;
 end if;
 end loop;
end $$;
-- Exercise actual RLS as a delegated practice member, not the database owner.
select set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',t.id,'session_id',s.id,'aal','aal2')::text,true) from enterprise_test_ids t join enterprise_test_sessions s on s.user_id=t.id where t.label='practice_member';
set local role authenticated;
do $$begin
 if (select count(*) from enterprise_accounts)<>1 then raise exception 'Enterprise account RLS leak';end if;
 if exists(select 1 from organizations where id in(select id from enterprise_test_ids where label like 'org_%')) then raise exception 'Group member can read child raw org rows';end if;
end $$;
reset role;
update enterprise_memberships set active=false where user_id=(select id from enterprise_test_ids where label='practice_member');
do $$begin if enterprise_member((select id from enterprise_test_ids where label='group_a')) then raise exception 'Revoked membership remains active';end if;end $$;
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