CREATE OR REPLACE FUNCTION public.has_signed_baa()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from baa_agreements where org_id = public.my_org_id())
$function$

