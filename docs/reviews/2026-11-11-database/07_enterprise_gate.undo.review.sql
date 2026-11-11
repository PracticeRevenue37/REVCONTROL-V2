-- HELD UNDO: restore captured access only with separate approval to reopen Enterprise.
-- Keep application/API denial in place until synthetic role tests pass.
GRANT EXECUTE ON FUNCTION public.enterprise_configure(text,jsonb),
 public.enterprise_dashboard(uuid,boolean),
 public.enterprise_findings_summary(uuid,uuid),
 public.enterprise_report_summary(uuid,uuid),
 public.enterprise_sso_save(uuid,uuid,text)
TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enterprise_key_write(uuid,text,text,text[],timestamptz,uuid,uuid),
 public.enterprise_key_revoke(uuid,uuid,uuid),
 public.enterprise_claim_deliveries()
TO service_role;
GRANT SELECT ON public.enterprise_accounts, public.enterprise_clients,
 public.enterprise_memberships, public.partner_brands, public.organization_sso
TO authenticated;
CREATE OR REPLACE FUNCTION public.enterprise_brand(p_org uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public
AS $function$
DECLARE b partner_brands;
BEGIN
 IF auth.role()<>'service_role' AND NOT(public.security_session_valid() AND
   (public.is_member(p_org) OR public.enterprise_manage_org(p_org))) THEN
   RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
 END IF;
 SELECT pb.* INTO b FROM partner_brands pb JOIN enterprise_clients c
 ON c.partner_id=pb.account_id WHERE c.org_id=p_org;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('name',b.name,'logo_data',b.logo_data,
 'primary_color',b.primary_color,'accent_color',b.accent_color,
 'custom_domain',CASE WHEN b.domain_verified THEN b.custom_domain ELSE NULL END,
 'domain_verified',b.domain_verified);
END $function$;
