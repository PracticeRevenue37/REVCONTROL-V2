-- Exact prior definitions from the 10:41 capture, with original service-only ACL.
CREATE OR REPLACE FUNCTION public.retention_due()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT o.id FROM organizations o WHERE NOT coalesce(o.is_internal,false) AND EXISTS(SELECT 1 FROM files f WHERE f.org_id=o.id) AND (SELECT max(r.published_at) FROM reports r WHERE r.org_id=o.id)<now()-make_interval(days=>get_setting('retention.days_after_release',180)::int) $function$;
REVOKE ALL ON FUNCTION public.retention_due() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_due() TO service_role;
CREATE OR REPLACE FUNCTION public.scrub_due_files()
RETURNS TABLE(id uuid,org_id uuid,storage_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT f.id,f.org_id,f.storage_path FROM files f WHERE intake_purpose='pre_submission' AND f.created_at<now()-make_interval(days=>get_setting('retention.days_after_release',180)::integer) LIMIT 100 $function$;
REVOKE ALL ON FUNCTION public.scrub_due_files() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.scrub_due_files() TO service_role;