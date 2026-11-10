-- Approved routines only. No setting write or purge invocation.
CREATE OR REPLACE FUNCTION public.retention_due() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT o.id FROM public.organizations o
 CROSS JOIN LATERAL(SELECT max(f.created_at) AS last_upload FROM public.files f WHERE f.org_id=o.id) f
 CROSS JOIN LATERAL(SELECT max(r.published_at) AS last_release FROM public.reports r WHERE r.org_id=o.id) r
 WHERE NOT coalesce(o.is_internal,false) AND NOT coalesce(o.is_client,false)
 AND NOT coalesce(o.is_test,false) AND o.phi_purged_at IS NULL AND f.last_upload IS NOT NULL
 AND greatest(r.last_release,f.last_upload)<now()-make_interval(days=>public.get_setting('retention.days_after_release',90)::int)
 AND NOT EXISTS(SELECT 1 FROM public.audit_runs a WHERE a.org_id=o.id AND a.status IN ('queued','running','scoring','awaiting_notes','qa_pending'))
 AND NOT EXISTS(SELECT 1 FROM public.files x WHERE x.org_id=o.id AND x.status IN ('parsing','quarantined'))
$$;
REVOKE ALL ON FUNCTION public.retention_due() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_due() TO service_role;
CREATE OR REPLACE FUNCTION public.scrub_due_files() RETURNS TABLE(id uuid,org_id uuid,storage_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT f.id,f.org_id,f.storage_path FROM public.files f
 WHERE f.intake_purpose='pre_submission' AND f.org_id IN (SELECT public.retention_due())
 AND f.created_at<now()-make_interval(days=>public.get_setting('retention.days_after_release',90)::int)
 ORDER BY f.created_at,f.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION public.scrub_due_files() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.scrub_due_files() TO service_role;