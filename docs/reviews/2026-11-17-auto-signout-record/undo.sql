-- Undo for fix.sql. Removes the function and the table (and any records in it).
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.security_record_auto_signout(text);
DROP TABLE IF EXISTS public.security_auto_signouts;
COMMIT;
