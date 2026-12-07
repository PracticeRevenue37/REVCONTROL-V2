-- 30_platform_objects.sql: objects migrations 0000-0191 created OUTSIDE public/app_private.
-- Run after 10_baseline.sql and 20_seed_config.sql, as postgres, on the NEW project only.

-- 1. Scheduler target: NEW random token generated here (never copied), disabled, placeholder host.
INSERT INTO app_private.cron_config (id, token, base_url, enabled)
VALUES (1, encode(extensions.gen_random_bytes(32), 'hex'), 'https://REPLACE-WITH-NEW-HOST/api/public/cron/', false)
ON CONFLICT (id) DO UPDATE SET token = EXCLUDED.token, base_url = EXCLUDED.base_url, enabled = false;

-- 2. Queue (0030)
SELECT pgmq.create('audit_jobs') WHERE NOT EXISTS (SELECT 1 FROM pgmq.list_queues() WHERE queue_name = 'audit_jobs');

-- 3. Live-update publication entries (0013_0014_...)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND tablename='audit_runs') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_runs; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND tablename='engine_jobs') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.engine_jobs; END IF;
END $$;

-- 4. Sign-up trigger on auth.users (0001/0011)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_signup();

-- 5. Private buckets (no database_export_* backup buckets)
INSERT INTO storage.buckets (id, name, public) VALUES
  ('uploads','uploads',false), ('reference','reference',false), ('connector-drop','connector-drop',false)
ON CONFLICT (id) DO NOTHING;

-- 6. storage.objects policies, exactly as live on Cloud
DROP POLICY IF EXISTS reference_admin_insert ON storage.objects;
CREATE POLICY reference_admin_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK ((bucket_id = 'reference'::text) AND public.is_admin());
DROP POLICY IF EXISTS uploads_insert ON storage.objects;
CREATE POLICY uploads_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  (bucket_id = 'uploads'::text) AND ((storage.foldername(name))[1] = (public.my_org_id())::text)
  AND public.is_practice_user(public.my_org_id()) AND public.has_signed_baa() AND public.uploads_open()
  AND (lower(name) !~ '\.(exe|bat|cmd|sh|js|msi|dll|ps1|vbs|jar|com|scr)$'::text)
  AND (((storage.foldername(name))[2] = 'notes'::text) OR public.upload_batch_open(public.my_org_id(), (storage.foldername(name))[2])));
DROP POLICY IF EXISTS uploads_server_only ON storage.objects;
CREATE POLICY uploads_server_only ON storage.objects FOR SELECT TO service_role USING (bucket_id = 'uploads'::text);

-- 7. Default privileges for objects postgres creates in public (Cloud values, Lovable-internal role omitted)
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

-- 8. All 7 schedules. Safe while cron_config.enabled = false (call_app_job makes no HTTP call).
-- Commands for rcm-hourly / rcm-monthly-leie / staff-mfa-check are inferred from the app's job router and
-- 0024/0025 (Cloud's cron.job is not readable from here); confirm with section 9 of verify.sql.
DO $$
DECLARE j record;
BEGIN
  FOR j IN SELECT * FROM (VALUES
    ('audit-worker','* * * * *','select public.audit_wake_worker()'),
    ('connectors-nightly','15 2 * * *','select public.call_app_job(''connectors-nightly'')'),
    ('monitoring-review-reminders','0 13 * * 1-5','select public.monitoring_review_reminders()'),
    ('daily-sam','30 15 * * *','select public.call_app_job(''daily-sam'')'),
    ('rcm-hourly','17 * * * *','select public.call_app_job(''hourly'')'),
    ('rcm-monthly-leie','0 7 3 * *','select public.call_app_job(''monthly-leie'')'),
    ('staff-mfa-check','23 * * * *','select public.check_staff_mfa_removals()')
  ) v(name, sched, cmd) LOOP
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = j.name) THEN
      PERFORM cron.schedule(j.name, j.sched, j.cmd);
    END IF;
  END LOOP;
END $$;
