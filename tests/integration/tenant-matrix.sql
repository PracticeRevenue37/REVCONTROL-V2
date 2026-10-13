-- TEST PROJECT ONLY: needs schema and generated synthetic records in TWO orgs.
-- Set TEST_OWNER_A_ID / TEST_ORG_A_ID / TEST_ORG_B_ID as transaction-local
-- settings before this script when adapting the harness. Missing fixtures FAIL.
-- No migrations, stored procedures or production objects are changed.
BEGIN;
CREATE TEMP TABLE matrix_ids AS SELECT
  'aaaaaaaa-0000-4000-8000-0000000000a1'::uuid AS owner_a,
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid AS org_a,
  'bbbbbbbb-0000-4000-8000-000000000001'::uuid AS org_b;
GRANT SELECT ON matrix_ids TO authenticated, anon;
CREATE FUNCTION pg_temp.assert_tenant_matrix() RETURNS void LANGUAGE plpgsql AS $$
DECLARE t record; n bigint; affected bigint; org uuid;
BEGIN
  SELECT org_b INTO org FROM matrix_ids;
  FOR t IN SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='org_id' LOOP
    BEGIN
      EXECUTE format('SELECT count(*) FROM public.%I WHERE org_id=$1',t.table_name) INTO n USING org;
      IF n<>0 THEN RAISE EXCEPTION 'Cross-tenant SELECT: %',t.table_name; END IF;
      -- Always rollback even an unexpectedly successful write.
      BEGIN
        EXECUTE format('UPDATE public.%I SET org_id=org_id WHERE org_id=$1',t.table_name) USING org;
        GET DIAGNOSTICS affected=ROW_COUNT;
        IF affected>0 THEN RAISE EXCEPTION 'Cross-tenant UPDATE: %',t.table_name; END IF;
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
      BEGIN
        EXECUTE format('DELETE FROM public.%I WHERE org_id=$1',t.table_name) USING org;
        GET DIAGNOSTICS affected=ROW_COUNT;
        IF affected>0 THEN RAISE EXCEPTION 'Cross-tenant DELETE: %',t.table_name; END IF;
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
END $$;
-- Positive fixture control is checked as owner BEFORE assuming denial means isolation.
DO $$ DECLARE t record; n bigint; BEGIN
 FOR t IN SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='org_id' AND is_nullable='NO' LOOP
  EXECUTE format('SELECT count(*) FROM public.%I WHERE org_id=$1',t.table_name) INTO n USING (SELECT org_b FROM matrix_ids);
  IF n=0 THEN RAISE EXCEPTION 'Missing synthetic B fixture for %: cannot prove isolation',t.table_name; END IF;
 END LOOP;
END $$;
SELECT set_config('request.jwt.claims', json_build_object('sub',(SELECT owner_a FROM matrix_ids),'role','authenticated','aal','aal1','session_id','aaaaaaaa-0000-4000-8000-000000000011','iat',extract(epoch from now())::bigint)::text,true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_tenant_matrix();
-- Nobody may mutate audit_log: any successful operation is a failure.
DO $$ BEGIN
 BEGIN UPDATE public.audit_log SET action=action; RAISE EXCEPTION 'audit_log UPDATE permitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN DELETE FROM public.audit_log; RAISE EXCEPTION 'audit_log DELETE permitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"role":"anon"}',true);
SET LOCAL ROLE anon;
DO $$ DECLARE t record; n bigint; BEGIN
 FOR t IN SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' LOOP
  BEGIN
   EXECUTE format('SELECT count(*) FROM public.%I',t.table_name) INTO n;
   IF n>0 THEN RAISE EXCEPTION 'Anonymous rows visible: %',t.table_name; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
END $$;
RESET ROLE;
ROLLBACK;