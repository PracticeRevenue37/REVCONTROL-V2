CREATE OR REPLACE FUNCTION public.staff_mfa_required() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce((SELECT value #>> '{}' FROM engine_settings WHERE key = 'security.require_mfa_internal'), 'true') <> 'false'; $$;
GRANT EXECUTE ON FUNCTION public.staff_mfa_required() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.internal_aal_ok() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.security_session_valid() AND (coalesce(auth.jwt()->>'aal','aal1')='aal2' OR NOT public.staff_mfa_required()); $$;

CREATE OR REPLACE FUNCTION public.check_staff_mfa_removals() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'auth' AS $function$
DECLARE r record; n integer := 0; req boolean := public.staff_mfa_required();
BEGIN
  DELETE FROM public.mfa_reset_approvals WHERE expires_at < now();
  FOR r IN
    SELECT p.id,
           EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = p.id AND f.status = 'verified') AS has_f,
           COALESCE(s.had_verified, false) AS had_f
      FROM public.profiles p LEFT JOIN public.staff_mfa_state s ON s.user_id = p.id
     WHERE p.role IN ('admin','coder','sales')
  LOOP
    IF r.has_f THEN
      INSERT INTO public.staff_mfa_state(user_id, had_verified, updated_at) VALUES (r.id, true, now())
        ON CONFLICT (user_id) DO UPDATE SET had_verified = true, updated_at = now() WHERE NOT staff_mfa_state.had_verified;
    ELSIF r.had_f THEN
      UPDATE public.staff_mfa_state SET had_verified = false, updated_at = now() WHERE user_id = r.id;
      IF req AND NOT EXISTS (SELECT 1 FROM public.mfa_reset_approvals a WHERE a.user_id = r.id AND a.expires_at > now()) THEN
        INSERT INTO public.security_events(kind, user_id) VALUES ('staff_mfa_removal_blocked', r.id);
        PERFORM public.mfa_end_all_sessions(r.id);
        n := n + 1;
      END IF;
    END IF;
  END LOOP;
  RETURN n;
END $function$;
REVOKE EXECUTE ON FUNCTION public.check_staff_mfa_removals() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_staff_mfa_removals() TO service_role;