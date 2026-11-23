-- Read-only post-apply verification (wrap in BEGIN; ... ROLLBACK; when running)
SELECT md5(pg_get_functiondef('public.email_on_sample()'::regprocedure)) AS fn_md5,
       pg_get_functiondef('public.email_on_sample()'::regprocedure) AS fndef;

SELECT t.tgname, md5(pg_get_triggerdef(t.oid)) AS trig_md5, pg_get_triggerdef(t.oid) AS trigdef
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'audit_runs' AND t.tgname = 'runs_email_sample' AND NOT t.tgisinternal;

SELECT p.proname,
       array_agg(DISTINCT r.rolname ORDER BY r.rolname) AS execute_roles
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
CROSS JOIN (VALUES ('public'), ('anon'), ('authenticated'), ('service_role'), ('postgres')) AS r(rolname)
WHERE n.nspname = 'public' AND p.proname = 'email_on_sample'
  AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')
GROUP BY p.proname;

SELECT key, value FROM public.engine_settings WHERE key = 'uploads.accept_real';