-- Guard: no function may read through the retired demo-isolation layer (slow; caused Modifier and Appeals timeouts).
-- Expect zero rows.
SELECT p.oid::regprocedure AS fn
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND array_to_string(p.proconfig, ',') LIKE '%audit_inputs%';
