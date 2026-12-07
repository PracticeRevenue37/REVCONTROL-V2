-- verify.sql: read-only schema comparison. Run on Lovable Cloud and on the new project, then diff the outputs.
-- psql -X -At -F ' | ' -f bootstrap/verify.sql > verify_new.txt
-- No row data is read. The Lovable-internal role sandbox_exec is stripped from ACLs.
\pset footer off
WITH s(n) AS (VALUES ('public'),('app_private'))
SELECT '1 counts', n, (SELECT count(*) FROM pg_class c WHERE c.relnamespace=n::regnamespace AND relkind IN ('r','p'))||' tables, '
 ||(SELECT count(*) FROM pg_class c WHERE c.relnamespace=n::regnamespace AND relkind='v')||' views, '
 ||(SELECT count(*) FROM pg_class c WHERE c.relnamespace=n::regnamespace AND relkind='i')||' indexes, '
 ||(SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid WHERE c.relnamespace=n::regnamespace AND c.relkind IN ('r','p','v') AND a.attnum>0 AND NOT a.attisdropped)||' columns, '
 ||(SELECT count(*) FROM pg_proc WHERE pronamespace=n::regnamespace)||' functions, '
 ||(SELECT count(*) FROM pg_policies WHERE schemaname=n)||' policies, '
 ||(SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace=n::regnamespace AND NOT tgisinternal)||' triggers, '
 ||(SELECT count(*) FROM pg_type WHERE typnamespace=n::regnamespace AND typtype='e')||' enums' FROM s ORDER BY 2;

SELECT '2 columns_md5', n.nspname, md5(string_agg(concat_ws(':',c.relname,a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull::text,pg_get_expr(d.adbin,d.adrelid)), '|' ORDER BY c.relname, a.attnum))
FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
WHERE n.nspname IN ('public','app_private') AND c.relkind IN ('r','p','v') AND a.attnum>0 AND NOT a.attisdropped GROUP BY n.nspname ORDER BY 2;

SELECT '3 functions_md5', n.nspname, count(*)||' '||md5(string_agg(pg_get_functiondef(p.oid), '|' ORDER BY p.oid::regprocedure::text))
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','app_private') AND p.prokind IN ('f','p') GROUP BY 2 ORDER BY 2;

SELECT '4 policies_md5', schemaname, count(*)||' '||md5(string_agg(concat_ws(':',tablename,policyname,permissive,array_to_string(roles,','),cmd,qual,with_check), '|' ORDER BY tablename, policyname))
FROM pg_policies WHERE schemaname IN ('public','app_private','storage') GROUP BY 2 ORDER BY 2;

-- auth/storage counts include Supabase-managed triggers; on a different Supabase release only 'public' and the auth sign-up trigger must match.
SELECT '5 triggers_md5', n.nspname, count(*)||' '||md5(string_agg(pg_get_triggerdef(t.oid), '|' ORDER BY c.relname, t.tgname))
FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('public','app_private','auth','storage') AND NOT t.tgisinternal GROUP BY 2 ORDER BY 2;

SELECT '6 rls', n.nspname, count(*) FILTER (WHERE c.relrowsecurity)||' rls-on / '||count(*)||' tables; md5 '||md5(string_agg(c.relname||c.relrowsecurity::text||c.relforcerowsecurity::text, '|' ORDER BY c.relname))
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','app_private') AND c.relkind IN ('r','p') GROUP BY 2 ORDER BY 2;

-- 7. ACLs normalized to (object, grantee, privilege): grantor and order ignored, owner and sandbox_exec skipped.
WITH o AS (
  SELECT 'tables' k, c.oid::regclass::text obj, c.relowner own, coalesce(c.relacl, acldefault(CASE WHEN c.relkind='S' THEN 's' ELSE 'r' END::"char", c.relowner)) acl
  FROM pg_class c WHERE c.relnamespace IN ('public'::regnamespace,'app_private'::regnamespace) AND c.relkind IN ('r','p','v','S')
  UNION ALL
  SELECT 'functions', p.oid::regprocedure::text, p.proowner, coalesce(p.proacl, acldefault('f', p.proowner))
  FROM pg_proc p WHERE p.pronamespace IN ('public'::regnamespace,'app_private'::regnamespace)
  UNION ALL
  SELECT 'schemas', n.nspname, n.nspowner, coalesce(n.nspacl, acldefault('n', n.nspowner))
  FROM pg_namespace n WHERE n.nspname IN ('public','app_private')
), e AS (
  SELECT o.k, o.obj, CASE WHEN x.grantee=0 THEN 'PUBLIC' ELSE x.grantee::regrole::text END who, x.privilege_type priv
  FROM o, aclexplode(o.acl) x WHERE x.grantee <> o.own
)
SELECT '7 grants_md5', k, count(*)||' '||md5(string_agg(obj||':'||who||':'||priv, '|' ORDER BY obj, who, priv))
FROM e WHERE who <> 'sandbox_exec' GROUP BY k ORDER BY 2;

SELECT '8 platform', 'extensions (versions may differ by Supabase release)', string_agg(extname||' '||extversion, ', ' ORDER BY extname) FROM pg_extension
UNION ALL SELECT '8 platform', 'pgmq', string_agg(substr(tablename,3), ', ' ORDER BY tablename) FROM pg_tables WHERE schemaname='pgmq' AND tablename LIKE 'q\_%'
UNION ALL SELECT '8 platform', 'realtime', string_agg(schemaname||'.'||tablename, ', ' ORDER BY tablename) FROM pg_publication_tables WHERE pubname='supabase_realtime'
UNION ALL SELECT '8 platform', 'buckets', string_agg(id||'(public='||public||')', ', ' ORDER BY id) FROM storage.buckets WHERE id NOT LIKE 'database_export_%'
UNION ALL SELECT '8 platform', 'enums', string_agg(t.typname||'['||(SELECT string_agg(enumlabel, ',' ORDER BY enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid)||']', ' ' ORDER BY t.typname) FROM pg_type t WHERE t.typnamespace='public'::regnamespace AND t.typtype='e';

-- New-project-only checks (schedules, cron_config, journal, flags): bootstrap/verify_new_only.sql
