-- 05_prepare.sql: run after 00_extensions.sql, before 10_baseline.sql, as postgres on the NEW project only.
-- pg_restore -n app_private lists the schema in its TOC but does not emit CREATE SCHEMA for it.
CREATE SCHEMA IF NOT EXISTS app_private;
-- Cloud nspacl for app_private is {postgres=UC/postgres}: owner only, no other grants.
REVOKE ALL ON SCHEMA app_private FROM PUBLIC, anon, authenticated, service_role;

-- A new Supabase project grants ALL to anon/authenticated/service_role by default. The dump emits only
-- GRANTs (never REVOKEs for roles absent from an ACL), so clear the defaults before the baseline creates
-- objects. 30_platform_objects.sql section 7 restores Cloud's default privileges afterwards.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
-- Functions also get EXECUTE for PUBLIC by default; the dump's REVOKE ... FROM PUBLIC lines handle the ones Cloud locked.
