-- Read-only post-apply verification (wrap in BEGIN; ... ROLLBACK; when running)
SELECT proname, pg_get_function_identity_arguments(p.oid) AS args, md5(pg_get_functiondef(p.oid)) AS def_md5
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND proname IN (
    'start_upload_batch',
    'register_scrub_file',
    'scrub_can_access',
    'scrub_org_upload_ready',
    'scrub_start_upload_batch',
    'scrub_register_file'
  )
ORDER BY proname;

SELECT p.proname,
       array_agg(DISTINCT r.rolname ORDER BY r.rolname) AS execute_roles
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
CROSS JOIN (VALUES ('public'), ('anon'), ('authenticated'), ('service_role'), ('postgres')) AS r(rolname)
WHERE n.nspname = 'public'
  AND p.proname IN ('scrub_org_upload_ready', 'scrub_start_upload_batch', 'scrub_register_file')
  AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')
GROUP BY p.proname
ORDER BY p.proname;

SELECT policyname, cmd, roles, md5(coalesce(with_check, '')) AS with_check_md5
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
  AND policyname IN ('uploads_insert', 'uploads_scrub_staff_insert')
ORDER BY policyname;

SELECT key, value FROM public.engine_settings WHERE key = 'uploads.accept_real';
SELECT count(*) AS summit_files FROM public.files WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';