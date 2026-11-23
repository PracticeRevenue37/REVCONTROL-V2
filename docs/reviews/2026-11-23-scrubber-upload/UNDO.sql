-- Exact rollback for Option B (removes only the three new objects; existing upload functions/policies were never altered).
DROP POLICY IF EXISTS uploads_scrub_staff_insert ON storage.objects;
DROP FUNCTION IF EXISTS public.scrub_register_file(uuid, text, text, text, bigint);
DROP FUNCTION IF EXISTS public.scrub_start_upload_batch(uuid, integer, bigint);
DROP FUNCTION IF EXISTS public.scrub_org_upload_ready(uuid);