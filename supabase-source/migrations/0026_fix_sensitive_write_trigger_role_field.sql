CREATE OR REPLACE FUNCTION public.security_sensitive_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
 IF auth.uid() IS NOT NULL THEN
  IF TG_TABLE_NAME = 'engine_settings' THEN
   PERFORM public.security_require_step_up();
  ELSIF TG_TABLE_NAME = 'profiles' THEN
   IF NEW.role IS DISTINCT FROM OLD.role THEN PERFORM public.security_require_step_up(); END IF;
  END IF;
 END IF;
 RETURN NEW;
END
$function$;