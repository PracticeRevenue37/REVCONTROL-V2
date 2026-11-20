-- PROPOSAL ONLY. NOT APPLIED. PostgreSQL 17; public schema only.
-- Preserve CRUD, RLS, function/sequence privileges and owner/service_role access.
BEGIN;
DO $guard$
BEGIN
 IF (SELECT md5(string_agg(format('%s:%s:%s:%s',c.relname,a.grantee::regrole,a.privilege_type,a.is_grantable),',' ORDER BY c.relname,a.grantee,a.privilege_type))
     FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     CROSS JOIN LATERAL aclexplode(c.relacl) a
     WHERE n.nspname='public' AND c.relkind IN ('r','p','m','v','f')
       AND a.grantee IN (0,'anon'::regrole,'authenticated'::regrole,'sandbox_exec'::regrole)
       AND a.privilege_type IN ('TRUNCATE','TRIGGER','REFERENCES','MAINTAIN'))
    IS DISTINCT FROM 'ea609c0501ea037cb69c750ff3b1600f'
 THEN RAISE EXCEPTION 'ACL_CHANGED_REFRESH_REVOKE_AND_UNDO'; END IF;
 IF EXISTS(SELECT 1 FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a
     WHERE d.defaclobjtype='r' AND d.defaclnamespace=0
       AND d.defaclrole IN ('postgres'::regrole,'supabase_admin'::regrole)
       AND a.grantee IN (0,'anon'::regrole,'authenticated'::regrole,'sandbox_exec'::regrole)
       AND a.privilege_type IN ('TRUNCATE','TRIGGER','REFERENCES','MAINTAIN'))
 THEN RAISE EXCEPTION 'GLOBAL_DEFAULTS_REQUIRE_SEPARATE_REVIEW'; END IF;
END $guard$;
REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN
 ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated, sandbox_exec;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
 REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLES FROM PUBLIC, anon, authenticated, sandbox_exec;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
 REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLES FROM PUBLIC, anon, authenticated, sandbox_exec;
DO $check$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     CROSS JOIN (VALUES ('anon'),('authenticated'),('sandbox_exec')) r(role_name)
     WHERE n.nspname='public' AND c.relkind IN ('r','p','m','v','f')
       AND has_table_privilege(r.role_name,c.oid,'TRUNCATE,TRIGGER,REFERENCES,MAINTAIN'))
 THEN RAISE EXCEPTION 'ELEVATED_EFFECTIVE_PRIVILEGES_REMAIN'; END IF;
 IF EXISTS(SELECT 1 FROM pg_default_acl d JOIN pg_namespace n ON n.oid=d.defaclnamespace
     CROSS JOIN LATERAL aclexplode(d.defaclacl) a
     WHERE n.nspname='public' AND d.defaclobjtype='r'
       AND a.grantee IN (0,'anon'::regrole,'authenticated'::regrole,'sandbox_exec'::regrole)
       AND a.privilege_type IN ('TRUNCATE','TRIGGER','REFERENCES','MAINTAIN'))
 THEN RAISE EXCEPTION 'ELEVATED_PUBLIC_DEFAULTS_REMAIN'; END IF;
END $check$;
COMMIT;
