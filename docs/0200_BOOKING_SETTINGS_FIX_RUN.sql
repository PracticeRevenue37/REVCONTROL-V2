-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 200 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1797683492601 THEN RAISE EXCEPTION 'STOP: apply 0199 first (200 journal rows)'; END IF;
END $journal$;

-- 0200: booking_settings_save gets "WHERE id = true" (Supabase safeupdate refuses an UPDATE without WHERE: error 21000).
-- Body, security, grants and settings rules are otherwise identical to 0199. No table, policy or data change.
DO $preflight$ BEGIN
  IF to_regprocedure('public.booking_settings_save(jsonb)') IS NULL THEN RAISE EXCEPTION 'STOP: booking_settings_save missing (apply 0199 first)'; END IF;
  IF position('UPDATE booking_settings SET' in pg_get_functiondef('public.booking_settings_save(jsonb)'::regprocedure)) = 0
     OR position('WHERE id = true' in pg_get_functiondef('public.booking_settings_save(jsonb)'::regprocedure)) > 0 THEN
    RAISE EXCEPTION 'STOP: booking_settings_save is not the 0199 version'; END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public.booking_settings_save(p jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.security_require_step_up();
  PERFORM public.require_admin();
  IF jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'INVALID_SETTINGS' USING errcode = '22023'; END IF;
  UPDATE booking_settings SET
    weekly_hours = coalesce(p -> 'weekly_hours', weekly_hours),
    blocked_dates = CASE WHEN p ? 'blocked_dates' THEN ARRAY(SELECT jsonb_array_elements_text(p -> 'blocked_dates')::date ORDER BY 1) ELSE blocked_dates END,
    min_notice_minutes = coalesce((p ->> 'min_notice_minutes')::integer, min_notice_minutes),
    meeting_link = coalesce(p ->> 'meeting_link', meeting_link),
    updated_by = auth.uid(), updated_at = now()
  WHERE id = true;
  INSERT INTO audit_log (actor_id, action, entity) VALUES (auth.uid(), 'booking_settings_changed', 'booking_settings');
END $$;
REVOKE ALL ON FUNCTION public.booking_settings_save(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_settings_save(jsonb) TO authenticated, service_role;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('c28ef066a1a71ce6fe8cbc8f836c96ca6896813617b4ad3307b4e933b4029e05', 1797769892601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM 'c28ef066a1a71ce6fe8cbc8f836c96ca6896813617b4ad3307b4e933b4029e05' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 201 THEN RAISE EXCEPTION 'STOP: 0200 must be the latest migration'; END IF;
END $undo_guard$;
CREATE OR REPLACE FUNCTION public.booking_settings_save(p jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.security_require_step_up();
  PERFORM public.require_admin();
  IF jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'INVALID_SETTINGS' USING errcode = '22023'; END IF;
  UPDATE booking_settings SET
    weekly_hours = coalesce(p -> 'weekly_hours', weekly_hours),
    blocked_dates = CASE WHEN p ? 'blocked_dates' THEN ARRAY(SELECT jsonb_array_elements_text(p -> 'blocked_dates')::date ORDER BY 1) ELSE blocked_dates END,
    min_notice_minutes = coalesce((p ->> 'min_notice_minutes')::integer, min_notice_minutes),
    meeting_link = coalesce(p ->> 'meeting_link', meeting_link),
    updated_by = auth.uid(), updated_at = now();
  INSERT INTO audit_log (actor_id, action, entity) VALUES (auth.uid(), 'booking_settings_changed', 'booking_settings');
END $$;
REVOKE ALL ON FUNCTION public.booking_settings_save(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_settings_save(jsonb) TO authenticated, service_role;
DELETE FROM drizzle.__drizzle_migrations WHERE hash='c28ef066a1a71ce6fe8cbc8f836c96ca6896813617b4ad3307b4e933b4029e05' AND created_at=1797769892601;
COMMIT;
*/
