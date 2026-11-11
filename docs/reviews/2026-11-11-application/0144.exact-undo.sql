CREATE OR REPLACE FUNCTION public.enterprise_brand(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare b partner_brands; begin if auth.role()<>'service_role' and not(public.security_session_valid() and (public.is_member(p_org) or public.enterprise_manage_org(p_org))) then raise exception 'Forbidden' using errcode='42501'; end if; select pb.* into b from partner_brands pb join enterprise_clients c on c.partner_id=pb.account_id where c.org_id=p_org; if not found then return null; end if; return jsonb_build_object('name',b.name,'logo_data',b.logo_data,'primary_color',b.primary_color,'accent_color',b.accent_color,'custom_domain',case when b.domain_verified then b.custom_domain else null end,'domain_verified',b.domain_verified); end $function$;
ALTER FUNCTION public.enterprise_brand(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enterprise_brand(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_brand(uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_brand(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_brand(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.enterprise_claim_deliveries()
 RETURNS SETOF enterprise_webhook_deliveries
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ update enterprise_webhook_deliveries set locked_until=now()+interval '2 minutes',lease_id=gen_random_uuid(),attempts=attempts+1 where id in(select d.id from enterprise_webhook_deliveries d join enterprise_webhooks w on w.id=d.subscription_id where d.status='pending' and d.next_attempt_at<=now() and (d.locked_until is null or d.locked_until<now()) and d.attempts<6 and w.active order by d.next_attempt_at for update of d skip locked limit 20) returning enterprise_webhook_deliveries.* $function$;
ALTER FUNCTION public.enterprise_claim_deliveries() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enterprise_claim_deliveries() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_claim_deliveries() TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_claim_deliveries() TO service_role;
CREATE OR REPLACE FUNCTION public.enterprise_configure(p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare a uuid; o uuid; k text; previous enterprise_clients; begin perform public.security_require_step_up(); if p_action='create' then if not(public.is_admin() and public.internal_aal_ok()) then raise exception 'Forbidden' using errcode='42501'; end if; insert into enterprise_accounts(name,kind) values(p_data->>'name',p_data->>'kind') returning id into a; insert into enterprise_memberships(account_id,user_id,role) values(a,auth.uid(),'admin'); elsif p_action='member' then a:=(p_data->>'account_id')::uuid; if not(public.is_admin() and public.internal_aal_ok()) then raise exception 'Forbidden' using errcode='42501'; end if; insert into enterprise_memberships(account_id,user_id,role,active) values(a,(p_data->>'user_id')::uuid,p_data->>'role',coalesce((p_data->>'active')::boolean,true)) on conflict(account_id,user_id) do update set role=excluded.role,active=excluded.active; elsif p_action='link' then a:=(p_data->>'account_id')::uuid; o:=(p_data->>'org_id')::uuid; if not public.enterprise_member(a,true) then raise exception 'Forbidden' using errcode='42501'; end if; select kind into k from enterprise_accounts where id=a; select * into previous from enterprise_clients where org_id=o for update; if not(public.is_admin() and public.internal_aal_ok()) then if not public.enterprise_manage_org(o) or (k='group' and previous.group_id is not null and previous.group_id<>a) or (k='partner' and previous.partner_id is not null and previous.partner_id<>a) then raise exception 'Client assignment requires staff authorization' using errcode='42501'; end if; end if; if p_data->>'location_id' is not null and not exists(select 1 from locations where id=(p_data->>'location_id')::uuid and org_id=o) then raise exception 'Invalid location'; end if; insert into enterprise_clients(org_id,group_id,partner_id,location_id) values(o,case when k='group' then a end,case when k='partner' then a end,(p_data->>'location_id')::uuid) on conflict(org_id) do update set group_id=case when k='group' then a else enterprise_clients.group_id end,partner_id=case when k='partner' then a else enterprise_clients.partner_id end,location_id=excluded.location_id; elsif p_action='brand' then a:=(p_data->>'account_id')::uuid; if not public.enterprise_member(a,true) or not exists(select 1 from enterprise_accounts where id=a and kind='partner') then raise exception 'Forbidden' using errcode='42501'; end if; insert into partner_brands(account_id,name,logo_data,primary_color,accent_color,custom_domain) values(a,p_data->>'name',p_data->>'logo_data',p_data->>'primary_color',p_data->>'accent_color',nullif(p_data->>'custom_domain','')) on conflict(account_id) do update set name=excluded.name,logo_data=excluded.logo_data,primary_color=excluded.primary_color,accent_color=excluded.accent_color,custom_domain=excluded.custom_domain,domain_verified=case when partner_brands.custom_domain is not distinct from excluded.custom_domain then partner_brands.domain_verified else false end,updated_at=now(); else raise exception 'Invalid action'; end if; insert into audit_log(actor_id,org_id,action,entity,entity_id) values(auth.uid(),o,'enterprise_'||p_action,'enterprise_accounts',a); return jsonb_build_object('id',a); end $function$;
ALTER FUNCTION public.enterprise_configure(text,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enterprise_configure(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_configure(text,jsonb) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_configure(text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_configure(text,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.enterprise_dashboard(p_account uuid, p_include_test boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare rows jsonb; begin if not public.enterprise_member(p_account) then raise exception 'Forbidden' using errcode='42501'; end if; select coalesce(jsonb_agg(jsonb_build_object('org_id',o.id,'name',o.name,'is_test',o.is_test,'location',l.name,'report',public.enterprise_report_summary(o.id),'recovered',(select coalesce(sum(rl.recovered_amount),0) from recovery_ledger rl where rl.org_id=o.id and exists(select 1 from reports r where r.run_id=rl.run_id and r.org_id=o.id and r.published_at is not null and r.unpublished_at is null and r.hold_reason is null and public.run_hold_reason(r.run_id) is null))) order by o.name),'[]'::jsonb) into rows from enterprise_clients c join organizations o on o.id=c.org_id left join locations l on l.id=c.location_id and l.org_id=o.id where (c.group_id=p_account or c.partner_id=p_account) and (p_include_test or not coalesce(o.is_test,false)); return jsonb_build_object('clients',rows,'practices',jsonb_array_length(rows),'opportunity',(select sum((x#>>'{report,opportunity}')::numeric) from jsonb_array_elements(rows)x),'underpayments',(select sum((x#>>'{report,underpayments}')::numeric) from jsonb_array_elements(rows)x),'recovered',(select sum((x->>'recovered')::numeric) from jsonb_array_elements(rows)x)); end $function$;
ALTER FUNCTION public.enterprise_dashboard(uuid,boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enterprise_dashboard(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_dashboard(uuid,boolean) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_dashboard(uuid,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_dashboard(uuid,boolean) TO service_role;
CREATE OR REPLACE FUNCTION public.enterprise_findings_summary(p_org uuid, p_report uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare r reports;begin if public.enterprise_report_summary(p_org,p_report) is null then return null;end if;select * into r from reports where org_id=p_org and id=p_report;return (select coalesce(jsonb_agg(jsonb_build_object('engine',x.engine,'severity',x.severity,'count',x.n)),'[]'::jsonb) from (select case when f.engine in ('ncci','underpayment','modifiers','em_distribution','icd10','denials','exclusion','enrollment','hygiene','specialty','ar','workflow','tier2') then f.engine else 'other' end engine,f.severity,count(*) n from findings f where f.org_id=p_org and f.run_id=r.run_id group by 1,2)x);end $function$;
ALTER FUNCTION public.enterprise_findings_summary(uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enterprise_findings_summary(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_findings_summary(uuid,uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_findings_summary(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_findings_summary(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.enterprise_key_revoke(p_org uuid, p_key uuid, p_actor uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ begin if auth.role()<>'service_role' then raise exception 'Forbidden' using errcode='42501';end if; update organization_api_keys set revoked_at=now() where id=p_key and org_id=p_org and revoked_at is null; if not found then raise exception 'Key unavailable';end if; insert into audit_log(actor_id,org_id,action,entity,entity_id) values(p_actor,p_org,'api_key_revoked','organization_api_keys',p_key);end $function$;
ALTER FUNCTION public.enterprise_key_revoke(uuid,uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enterprise_key_revoke(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_key_revoke(uuid,uuid,uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_key_revoke(uuid,uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.enterprise_key_write(p_org uuid, p_name text, p_hash text, p_scopes text[], p_expires timestamp with time zone, p_replace uuid DEFAULT NULL::uuid, p_actor uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare k uuid; begin if auth.role()<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if; if p_expires<=now() or p_expires>now()+interval '366 days' then raise exception 'Invalid expiry'; end if; if p_replace is not null then update organization_api_keys set revoked_at=now() where id=p_replace and org_id=p_org and revoked_at is null; if not found then raise exception 'Key unavailable'; end if; end if; insert into organization_api_keys(org_id,name,key_hash,scopes,expires_at,created_by) values(p_org,p_name,p_hash,p_scopes,p_expires,p_actor) returning id into k; insert into audit_log(actor_id,org_id,action,entity,entity_id) values(p_actor,p_org,case when p_replace is null then 'api_key_created' else 'api_key_rotated' end,'organization_api_keys',k); return k; end $function$;
ALTER FUNCTION public.enterprise_key_write(uuid,text,text,text[],timestamp with time zone,uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enterprise_key_write(uuid,text,text,text[],timestamp with time zone,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_key_write(uuid,text,text,text[],timestamp with time zone,uuid,uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_key_write(uuid,text,text,text[],timestamp with time zone,uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.enterprise_report_summary(p_org uuid, p_report uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare r reports; v numeric; begin if auth.role()<>'service_role' and not(public.security_session_valid() and (public.is_member(p_org) or exists(select 1 from enterprise_clients c where c.org_id=p_org and (public.enterprise_member(c.group_id) or public.enterprise_member(c.partner_id))))) then raise exception 'Forbidden' using errcode='42501'; end if; select * into r from reports where org_id=p_org and (p_report is null or id=p_report) and published_at is not null and unpublished_at is null and hold_reason is null and public.run_hold_reason(run_id) is null order by published_at desc,version desc limit 1; if not found then return null; end if; select sum(round(value::numeric)) into v from jsonb_each_text(coalesce(r.payload#>'{headline,buckets}','{}'::jsonb)) where value::numeric>0; return jsonb_build_object('report_id',r.id,'run_id',r.run_id,'version',r.version,'org_id',r.org_id,'published_at',r.published_at,'opportunity',coalesce(v,(r.payload#>>'{headline,usd}')::numeric),'underpayments',(r.payload#>>'{underpayments,period_usd}')::numeric,'recoverable_denials',(r.payload#>>'{denials,recoverable_usd}')::numeric,'findings',(select count(*) from findings f where f.run_id=r.run_id and f.org_id=r.org_id)); end $function$;
ALTER FUNCTION public.enterprise_report_summary(uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enterprise_report_summary(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_report_summary(uuid,uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_report_summary(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_report_summary(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.enterprise_sso_save(p_org uuid, p_provider uuid, p_domain text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ begin perform public.security_require_step_up(); if not(public.is_admin() and public.internal_aal_ok()) then raise exception 'Forbidden' using errcode='42501'; end if; if not exists(select 1 from auth.sso_providers where id=p_provider and not coalesce(disabled,false)) then raise exception 'Provider is not configured'; end if; insert into organization_sso(org_id,provider_id,domain) values(p_org,p_provider,lower(p_domain)) on conflict(org_id) do update set provider_id=excluded.provider_id,domain=excluded.domain,verified_at=null,verified_by=null,sso_only=false; insert into audit_log(actor_id,org_id,action,entity,entity_id) values(auth.uid(),p_org,'sso_provider_bound','organization_sso',p_org); end $function$;
ALTER FUNCTION public.enterprise_sso_save(uuid,uuid,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enterprise_sso_save(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_sso_save(uuid,uuid,text) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_sso_save(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_sso_save(uuid,uuid,text) TO service_role;
GRANT SELECT ON public.enterprise_accounts TO authenticated;
GRANT SELECT ON public.enterprise_clients TO authenticated;
GRANT SELECT ON public.enterprise_memberships TO authenticated;
GRANT SELECT ON public.organization_sso TO authenticated;
GRANT SELECT ON public.partner_brands TO authenticated;
