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

SELECT '7 grants_md5', 'tables', md5(string_agg(c.oid::regclass::text||'='||regexp_replace(coalesce(c.relacl::text,'default'),'sandbox_exec[^,}]*,?','','g'), '|' ORDER BY c.oid::regclass::text))
FROM pg_class c WHERE c.relnamespace IN ('public'::regnamespace,'app_private'::regnamespace) AND c.relkind IN ('r','p','v','S')
UNION ALL
SELECT '7 grants_md5', 'functions', md5(string_agg(p.oid::regprocedure::text||'='||regexp_replace(coalesce(p.proacl::text,'default'),'sandbox_exec[^,}]*,?','','g'), '|' ORDER BY p.oid::regprocedure::text))
FROM pg_proc p WHERE p.pronamespace IN ('public'::regnamespace,'app_private'::regnamespace);

SELECT '8 platform', 'extensions (versions may differ by Supabase release)', string_agg(extname||' '||extversion, ', ' ORDER BY extname) FROM pg_extension
UNION ALL SELECT '8 platform', 'pgmq', string_agg(substr(tablename,3), ', ' ORDER BY tablename) FROM pg_tables WHERE schemaname='pgmq' AND tablename LIKE 'q\_%'
UNION ALL SELECT '8 platform', 'realtime', string_agg(schemaname||'.'||tablename, ', ' ORDER BY tablename) FROM pg_publication_tables WHERE pubname='supabase_realtime'
UNION ALL SELECT '8 platform', 'buckets', string_agg(id||'(public='||public||')', ', ' ORDER BY id) FROM storage.buckets WHERE id NOT LIKE 'database_export_%'
UNION ALL SELECT '8 platform', 'enums', string_agg(t.typname||'['||(SELECT string_agg(enumlabel, ',' ORDER BY enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid)||']', ' ' ORDER BY t.typname) FROM pg_type t WHERE t.typnamespace='public'::regnamespace AND t.typtype='e';

-- 9. Schedules: readable on the NEW project only (Cloud's cron schema is not exposed to this reader).
-- SELECT '9 cron', jobname, schedule||' | '||command FROM cron.job ORDER BY jobname;
