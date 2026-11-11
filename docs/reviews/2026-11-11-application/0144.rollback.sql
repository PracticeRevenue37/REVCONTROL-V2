CREATE OR REPLACE FUNCTION public.enterprise_brand(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare b partner_brands; begin if auth.role()<>'service_role' and not(public.security_session_valid() and (public.is_member(p_org) or public.enterprise_manage_org(p_org))) then raise exception 'Forbidden' using errcode='42501'; end if; select pb.* into b from partner_brands pb join enterprise_clients c on c.partner_id=pb.account_id where c.org_id=p_org; if not found then return null; end if; return jsonb_build_object('name',b.name,'logo_data',b.logo_data,'primary_color',b.primary_color,'accent_color',b.accent_color,'custom_domain',case when b.domain_verified then b.custom_domain else null end,'domain_verified',b.domain_verified); end $function$;
REVOKE ALL ON FUNCTION public.enterprise_brand(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_brand(uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_brand(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_brand(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.enterprise_claim_deliveries() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_claim_deliveries() TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_claim_deliveries() TO service_role;
REVOKE ALL ON FUNCTION public.enterprise_configure(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_configure(text,jsonb) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_configure(text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_configure(text,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.enterprise_dashboard(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_dashboard(uuid,boolean) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_dashboard(uuid,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_dashboard(uuid,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.enterprise_findings_summary(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_findings_summary(uuid,uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_findings_summary(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_findings_summary(uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.enterprise_key_revoke(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_key_revoke(uuid,uuid,uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_key_revoke(uuid,uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.enterprise_key_write(uuid,text,text,text[],timestamp with time zone,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_key_write(uuid,text,text,text[],timestamp with time zone,uuid,uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_key_write(uuid,text,text,text[],timestamp with time zone,uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.enterprise_report_summary(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_report_summary(uuid,uuid) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_report_summary(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_report_summary(uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.enterprise_sso_save(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_sso_save(uuid,uuid,text) TO postgres;
GRANT EXECUTE ON FUNCTION public.enterprise_sso_save(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enterprise_sso_save(uuid,uuid,text) TO service_role;
GRANT SELECT ON public.enterprise_accounts TO authenticated;
GRANT SELECT ON public.enterprise_clients TO authenticated;
GRANT SELECT ON public.enterprise_memberships TO authenticated;
GRANT SELECT ON public.organization_sso TO authenticated;
GRANT SELECT ON public.partner_brands TO authenticated;
