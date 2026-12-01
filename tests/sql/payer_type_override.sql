-- Disposable local PostgreSQL only; synthetic fixture schema, not the live database.
\set ON_ERROR_STOP 1
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
CREATE FUNCTION public.security_session_valid() RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.session_valid',true),'true')='true' $$;
CREATE FUNCTION public.is_org_owner(o uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.persona',true),'owner')='owner' AND o='00000000-0000-0000-0000-000000000001'::uuid $$;
CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.persona',true)='admin' $$;
CREATE TABLE public.payers(id uuid PRIMARY KEY, org_id uuid, name text, standard_name text, payer_type text, financial_class text, standard_confirmed boolean, confirmed boolean);
CREATE TABLE public.audit_log(actor_id uuid,org_id uuid,action text,entity text,entity_id uuid);
INSERT INTO payers(id,org_id,name,payer_type,financial_class,standard_name)
SELECT md5(n)::uuid,'00000000-0000-0000-0000-000000000001',n,'other','CI','UnitedHealthcare'
FROM unnest(ARRAY['United Medicare Advantage','AARP','Humana Gold Plus','Humana MAPD','Humana D-SNP','Humana']) n;
INSERT INTO payers VALUES(md5('Humana Unknown')::uuid,'00000000-0000-0000-0000-000000000001','Humana','Humana','other',NULL,false,false);
\ir ../../drizzle/migrations/0184_payer_type_override_and_backfill.sql
DO $$ DECLARE n text; p uuid; persona text; failures int:=0; checks int:=0; BEGIN
 FOREACH n IN ARRAY ARRAY['United Medicare Advantage','AARP','Humana Gold Plus','Humana MAPD','Humana D-SNP'] LOOP
  p:=md5(n)::uuid;
  IF (SELECT payer_type FROM payers WHERE id=p) IS DISTINCT FROM 'medicare_advantage' THEN RAISE EXCEPTION 'BACKFILL_ADVANTAGE:%',n; END IF;
  checks:=checks+1;
  UPDATE payers SET payer_type='other',financial_class='Other' WHERE id=p;
  PERFORM confirm_payer_mapping(p,n);
  IF NOT EXISTS(SELECT 1 FROM payers WHERE id=p AND payer_type='medicare_advantage' AND financial_class='Medicare Advantage') THEN RAISE EXCEPTION 'CONFIRM_ADVANTAGE:%',n; END IF;
  checks:=checks+1;
 END LOOP;
 IF (SELECT payer_type FROM payers WHERE id=md5('Humana')::uuid) IS DISTINCT FROM 'commercial' THEN RAISE EXCEPTION 'HUMANA_CI_INDICATOR'; END IF;
 checks:=checks+1;
 p:=md5('Humana Unknown')::uuid;
 PERFORM confirm_payer_mapping(p,'Humana');
 IF (SELECT payer_type FROM payers WHERE id=p) IS DISTINCT FROM 'other' THEN RAISE EXCEPTION 'HUMANA_NAME_ONLY'; END IF;
 checks:=checks+1;
 PERFORM set_payer_type(p,'medicaid');
 PERFORM confirm_payer_mapping(p,'Humana Gold Plus');
 IF (SELECT payer_type FROM payers WHERE id=p) IS DISTINCT FROM 'medicaid' THEN RAISE EXCEPTION 'OVERRIDE_NOT_PRESERVED'; END IF;
 checks:=checks+1;
 IF NOT EXISTS(SELECT 1 FROM audit_log WHERE action='set_payer_type' AND entity_id=p) THEN RAISE EXCEPTION 'MISSING_OVERRIDE_AUDIT'; END IF;
 checks:=checks+1;
 FOREACH persona IN ARRAY ARRAY['member','coder','sales','other_owner'] LOOP
  PERFORM set_config('test.persona',persona,true);
  BEGIN PERFORM set_payer_type(p,'commercial'); EXCEPTION WHEN insufficient_privilege THEN failures:=failures+1; END;
 END LOOP;
 IF failures<>4 THEN RAISE EXCEPTION 'ROLE_REFUSALS:%',failures; END IF;
 checks:=checks+4;
 PERFORM set_config('test.persona','admin',true);
 PERFORM set_payer_type(p,'self_pay');
 IF (SELECT payer_type FROM payers WHERE id=p) IS DISTINCT FROM 'self_pay' THEN RAISE EXCEPTION 'ADMIN_OVERRIDE'; END IF;
 checks:=checks+1;
 PERFORM set_config('test.session_valid','false',true);
 BEGIN PERFORM set_payer_type(p,'commercial'); RAISE EXCEPTION 'INVALID_SESSION_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 checks:=checks+1;
 IF has_function_privilege('anon','public.set_payer_type(uuid,text)','execute') OR NOT has_function_privilege('authenticated','public.set_payer_type(uuid,text)','execute') THEN RAISE EXCEPTION 'OVERRIDE_GRANTS'; END IF;
 checks:=checks+1;
 RAISE NOTICE 'PAYER SQL TESTS PASSED: % checks',checks;
END $$;