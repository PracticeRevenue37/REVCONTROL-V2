DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.engine_settings
    WHERE key = 'uploads.accept_real' AND value = 'false'::jsonb
  ) THEN
    RAISE EXCEPTION 'STOP: real uploads are not confirmed OFF';
  END IF;

  IF md5(pg_get_functiondef('public.call_app_job(text)'::regprocedure))
     IS DISTINCT FROM 'feefe26bb8e992a8e1897b16f203a2a5' THEN
    RAISE EXCEPTION 'STOP: call_app_job baseline changed';
  END IF;
END $preflight$;

ALTER TABLE app_private.cron_config
  ADD COLUMN IF NOT EXISTS base_url text,
  ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;

UPDATE app_private.cron_config
SET base_url = 'https://project--51e0241f-fb2f-410b-8ec9-c7580831a3bf.lovable.app/api/public/cron/'
WHERE id = 1 AND base_url IS NULL;

CREATE OR REPLACE FUNCTION public.call_app_job(p_job text)
RETURNS bigint
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  select net.http_post(
    url := coalesce(c.base_url, 'https://project--51e0241f-fb2f-410b-8ec9-c7580831a3bf.lovable.app/api/public/cron/') || p_job,
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || c.token),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000)
  from app_private.cron_config c
  where c.id = 1 and c.enabled
$function$;