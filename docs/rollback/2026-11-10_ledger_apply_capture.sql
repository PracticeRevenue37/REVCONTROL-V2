-- READ ONLY. Run immediately before any approved ledger application.
-- Save the result verbatim to docs/rollback/<actual-UTC>_ledger_exact_undo.sql.
-- Also save exact proacl/owner and absence/presence for every routine the package changes.
SELECT now() AS captured_at,p.oid::regprocedure::text AS signature,
  pg_get_functiondef(p.oid) AS definition,p.proacl,p.proowner,
  md5(pg_get_functiondef(p.oid)) AS fingerprint
FROM pg_proc p WHERE p.pronamespace='public'::regnamespace
  AND p.proname IN ('recovery_sync_run','recovery_canonical_key','admin_reset_summit_ledger','admin_restore_summit_ledger');
-- Recheck these fingerprints under the application transaction lock; abort on drift.