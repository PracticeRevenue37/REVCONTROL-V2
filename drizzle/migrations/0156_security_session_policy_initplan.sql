-- Apply only the reviewed 69-policy snapshot; abort atomically on drift.
DO $migration$
DECLARE
  p record;
  v_count integer;
  v_snapshot text;
  v_grants text;
  v_after text;
  v_sql text;
BEGIN
  SELECT count(*),md5(string_agg(row(schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check)::text,E'\n' ORDER BY schemaname,tablename,policyname))
    INTO v_count,v_snapshot FROM pg_policies
    WHERE qual LIKE '%security_session_valid()%' OR with_check LIKE '%security_session_valid()%';
  IF v_count<>69 OR v_snapshot<>'e9abe7e0f2940f181340852ef9253699' THEN
    RAISE EXCEPTION 'POLICY_BASELINE_CHANGED';
  END IF;
  SELECT md5(string_agg(row(n.nspname,c.relname,c.relacl::text,c.relrowsecurity,c.relforcerowsecurity)::text,E'\n' ORDER BY n.nspname,c.relname)) INTO v_grants
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('public','storage') AND c.relkind IN ('r','p');
  IF v_grants<>'cfc103d645f899e43ec715d4a99253d5' THEN RAISE EXCEPTION 'GRANTS_RLS_BASELINE_CHANGED'; END IF;
  FOR p IN SELECT * FROM pg_policies
      WHERE qual LIKE '%security_session_valid()%' OR with_check LIKE '%security_session_valid()%'
      ORDER BY schemaname,tablename,policyname
  LOOP
    v_sql:=format('ALTER POLICY %I ON %I.%I',p.policyname,p.schemaname,p.tablename);
    IF p.qual IS NOT NULL THEN
      v_sql:=v_sql || ' USING (' || replace(p.qual,'security_session_valid()','(select public.security_session_valid())') || ')';
    END IF;
    IF p.with_check IS NOT NULL THEN
      v_sql:=v_sql || ' WITH CHECK (' || replace(p.with_check,'security_session_valid()','(select public.security_session_valid())') || ')';
    END IF;
    EXECUTE v_sql;
  END LOOP;
  SELECT count(*),md5(string_agg(row(schemaname,tablename,policyname,permissive,roles,cmd,
      replace(qual,'( SELECT security_session_valid() AS security_session_valid)','security_session_valid()'),
      replace(with_check,'( SELECT security_session_valid() AS security_session_valid)','security_session_valid()'))::text,E'\n' ORDER BY schemaname,tablename,policyname))
    INTO v_count,v_after FROM pg_policies
    WHERE qual LIKE '%security_session_valid()%' OR with_check LIKE '%security_session_valid()%';
  IF v_count<>69 OR v_after<>v_snapshot THEN RAISE EXCEPTION 'POLICY_WRAPPER_CHECK_FAILED'; END IF;
  SELECT md5(string_agg(row(n.nspname,c.relname,c.relacl::text,c.relrowsecurity,c.relforcerowsecurity)::text,E'\n' ORDER BY n.nspname,c.relname)) INTO v_after
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('public','storage') AND c.relkind IN ('r','p');
  IF v_after<>v_grants THEN RAISE EXCEPTION 'GRANTS_RLS_CHECK_FAILED'; END IF;
END $migration$;