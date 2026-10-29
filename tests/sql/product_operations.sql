-- Disposable database only; rolled back. Never run against production.
BEGIN;
DO $$ BEGIN IF current_setting('app.env',true) IS DISTINCT FROM 'test' THEN RAISE EXCEPTION 'Disposable test database required'; END IF; END $$;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
INSERT INTO public.feature_flags(flag,enabled,rollout_percent,organization_allow_list) VALUES('synthetic_flag',true,0,ARRAY['11111111-1111-4111-8111-111111111111'::uuid]);
DO $$ BEGIN
 IF NOT public.feature_enabled('synthetic_flag','11111111-1111-4111-8111-111111111111') THEN RAISE EXCEPTION 'Allowlisted practice denied'; END IF;
 IF public.feature_enabled('synthetic_flag','22222222-2222-4222-8222-222222222222') THEN RAISE EXCEPTION 'Cross-practice flag leak'; END IF;
 UPDATE public.feature_flags SET enabled=false WHERE flag='synthetic_flag';
 IF public.feature_enabled('synthetic_flag','11111111-1111-4111-8111-111111111111') THEN RAISE EXCEPTION 'Disabled flag bypass'; END IF;
 IF has_table_privilege('authenticated','public.feature_flags','UPDATE') THEN RAISE EXCEPTION 'Browser can edit flags'; END IF;
 IF has_table_privilege('anon','public.release_notes','SELECT') THEN RAISE EXCEPTION 'Anonymous changelog grant'; END IF;
END $$;
ROLLBACK;