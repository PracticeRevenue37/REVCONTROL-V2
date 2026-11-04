-- Q6: support tickets are admin only (minimum necessary), with a valid session and two-step sign-in.
CREATE OR REPLACE FUNCTION public.is_support_staff() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.security_session_valid() AND public.is_admin() AND public.internal_aal_ok()
$$;