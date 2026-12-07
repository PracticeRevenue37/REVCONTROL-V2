-- verify_new_only.sql: run on the NEW project only (Cloud's cron schema is not readable from Lovable).
-- psql -X -At -F ' | ' -f bootstrap\verify_new_only.sql. Never prints the cron token.
\pset footer off
SELECT 'cron', jobname, schedule||' | '||command FROM cron.job ORDER BY jobname;
SELECT 'cron_config', enabled::text, base_url||' | token length '||length(token) FROM app_private.cron_config WHERE id = 1;
SELECT 'journal', count(*)::text, max(created_at)::text FROM drizzle.__drizzle_migrations;
SELECT 'uploads.accept_real', value::text, '' FROM public.engine_settings WHERE key = 'uploads.accept_real';
SELECT 'feature_flag', flag, enabled||' / '||rollout_percent||' / '||coalesce(cardinality(organization_allow_list),0) FROM public.feature_flags ORDER BY flag;
