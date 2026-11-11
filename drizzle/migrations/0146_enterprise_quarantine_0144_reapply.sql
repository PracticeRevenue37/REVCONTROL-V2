-- HELD PROPOSAL. No existing RLS, memberships or audit calculations changed.
-- Static quarantine: deployment must reject enterprise/API calls before admin data reads.
REVOKE EXECUTE ON FUNCTION public.enterprise_configure(text,jsonb),
 public.enterprise_dashboard(uuid,boolean),
 public.enterprise_findings_summary(uuid,uuid),
 public.enterprise_report_summary(uuid,uuid),
 public.enterprise_sso_save(uuid,uuid,text)
FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.enterprise_key_write(uuid,text,text,text[],timestamptz,uuid,uuid),
 public.enterprise_key_revoke(uuid,uuid,uuid),
 public.enterprise_claim_deliveries()
FROM PUBLIC, anon, authenticated, service_role;
REVOKE SELECT ON public.enterprise_accounts, public.enterprise_clients,
 public.enterprise_memberships, public.partner_brands, public.organization_sso
FROM anon, authenticated;
-- Keep underlying authorization functions: existing policies depend on them.
-- Optional branding returns nothing while service is held OFF; reports/email remain usable.
CREATE OR REPLACE FUNCTION public.enterprise_brand(p_org uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public
AS $function$
BEGIN
 IF auth.role()<>'service_role' AND NOT(public.security_session_valid() AND
   (public.is_member(p_org) OR public.enterprise_manage_org(p_org))) THEN
   RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
 END IF;
 RETURN NULL;
END $function$;
