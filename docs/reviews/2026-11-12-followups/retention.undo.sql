-- REVIEW ONLY. Live definition/ACL capture 12 Nov 2026 ~09:25 UTC. Recapture before execution.

-- retention_due: d531537464150bee27839a6b9d410247
CREATE OR REPLACE FUNCTION public.retention_due()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT o.id FROM public.organizations o
 CROSS JOIN LATERAL(SELECT max(f.created_at) AS last_upload FROM public.files f WHERE f.org_id=o.id) f
 CROSS JOIN LATERAL(SELECT max(r.published_at) AS last_release FROM public.reports r WHERE r.org_id=o.id) r
 WHERE NOT coalesce(o.is_internal,false) AND NOT coalesce(o.is_client,false)
 AND NOT coalesce(o.is_test,false) AND o.phi_purged_at IS NULL AND f.last_upload IS NOT NULL
 AND greatest(r.last_release,f.last_upload)<now()-make_interval(days=>public.get_setting('retention.days_after_release',90)::int)
 AND NOT EXISTS(SELECT 1 FROM public.audit_runs a WHERE a.org_id=o.id AND a.status IN ('queued','running','scoring','awaiting_notes','qa_pending'))
 AND NOT EXISTS(SELECT 1 FROM public.files x WHERE x.org_id=o.id AND x.status IN ('parsing','quarantined'))
$function$;
ALTER FUNCTION public.retention_due() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.retention_due() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.retention_due() TO postgres;
GRANT EXECUTE ON FUNCTION public.retention_due() TO service_role;
