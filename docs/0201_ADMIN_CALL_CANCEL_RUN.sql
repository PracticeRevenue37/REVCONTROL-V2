-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 201 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1797769892601 THEN RAISE EXCEPTION 'STOP: apply 0200 first (201 journal rows)'; END IF;
END $journal$;

-- 0201: admin cancel for a booked call. Only a Booked call whose slot has not ended can be cancelled.
-- The practice and the team are told by the existing cancelled emails (booking_queue_emails). No table, policy or data change.
DO $preflight$ BEGIN
  IF to_regprocedure('public.admin_call_cancel(uuid)') IS NOT NULL THEN RAISE EXCEPTION 'STOP: admin_call_cancel already exists'; END IF;
  IF to_regprocedure('public.require_admin()') IS NULL OR to_regprocedure('public.booking_queue_emails(uuid,text,uuid)') IS NULL OR to_regprocedure('public.call_set_status(uuid,text)') IS NULL THEN RAISE EXCEPTION 'STOP: 0199 booking functions missing (apply 0199 and 0200 first)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.call_requests'::regclass AND conname = 'call_requests_status_check' AND pg_get_constraintdef(oid) LIKE '%''Cancelled''%') THEN RAISE EXCEPTION 'STOP: Cancelled status missing (apply 0199 first)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'call_requests' AND column_name = 'cancelled_at') THEN RAISE EXCEPTION 'STOP: cancelled_at column missing (apply 0199 first)'; END IF;
END $preflight$;

CREATE FUNCTION public.admin_call_cancel(p_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r call_requests;
BEGIN
  PERFORM public.require_admin();
  UPDATE call_requests SET status = 'Cancelled', cancelled_at = now()
  WHERE id = p_id AND status = 'Booked' AND slot_start + interval '30 minutes' > now()
  RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'CALL_NOT_FOUND' USING errcode = 'P0404'; END IF;
  INSERT INTO audit_log (actor_id, org_id, action, entity, entity_id) VALUES (auth.uid(), r.org_id, 'call_request_cancelled_by_admin', 'call_requests', r.id);
  PERFORM public.booking_queue_emails(r.id, 'cancelled', r.user_id);
  RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.admin_call_cancel(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_call_cancel(uuid) TO authenticated, service_role;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('db44baabc308f0ceea6da760809431d4eac3a5b7ab2c4f4adc25db7ca1842f86', 1797856292601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM 'db44baabc308f0ceea6da760809431d4eac3a5b7ab2c4f4adc25db7ca1842f86' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 202 THEN RAISE EXCEPTION 'STOP: 0201 must be the latest migration'; END IF;
END $undo_guard$;
-- Calls already cancelled by an admin stay Cancelled; only the function and its journal row are removed.
DROP FUNCTION public.admin_call_cancel(uuid);
DELETE FROM drizzle.__drizzle_migrations WHERE hash='db44baabc308f0ceea6da760809431d4eac3a5b7ab2c4f4adc25db7ca1842f86' AND created_at=1797856292601;
COMMIT;
*/
