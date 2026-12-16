-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 199 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1797597092601 THEN RAISE EXCEPTION 'STOP: apply 0198 first (199 journal rows)'; END IF;
END $journal$;

-- 0199: built-in meeting booking. Admin weekly hours, 30-minute slots in Eastern Time, one booking per slot enforced by
-- the database, one upcoming call per practice, reschedule/cancel, queued booking emails and the call_booked lead status.
-- Extends call_requests additively; call_request_submit and every existing function stay unchanged.
DO $preflight$ BEGIN
  IF to_regclass('public.call_requests') IS NULL OR to_regclass('public.email_outbox') IS NULL OR to_regclass('public.organizations') IS NULL THEN RAISE EXCEPTION 'STOP: base tables missing'; END IF;
  IF to_regprocedure('public.call_request_submit(jsonb,uuid,uuid,text)') IS NULL THEN RAISE EXCEPTION 'STOP: 0164 call request intake missing'; END IF;
  IF to_regprocedure('public.feature_enabled(text,uuid)') IS NULL OR to_regprocedure('public.require_admin()') IS NULL OR to_regprocedure('public.is_admin()') IS NULL
     OR to_regprocedure('public.security_require_step_up()') IS NULL OR to_regprocedure('public.security_session_valid()') IS NULL THEN RAISE EXCEPTION 'STOP: security helpers missing'; END IF;
  IF pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conrelid = 'public.call_requests'::regclass AND conname = 'call_requests_status_check')) IS DISTINCT FROM
     $c$CHECK ((status = ANY (ARRAY['New'::text, 'Contacted'::text, 'Done'::text])))$c$ THEN RAISE EXCEPTION 'STOP: call_requests status check changed'; END IF;
  IF pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conrelid = 'public.call_requests'::regclass AND conname = 'call_requests_topic_check')) IS DISTINCT FROM
     $c$CHECK ((topic = ANY (ARRAY['free audit review'::text, 'pricing'::text, 'billing services'::text, 'other'::text])))$c$ THEN RAISE EXCEPTION 'STOP: call_requests topic check changed'; END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'call_requests' AND column_name IN ('slot_start','meeting_link','rescheduled_from','cancelled_at')) THEN RAISE EXCEPTION 'STOP: booking columns already exist'; END IF;
  IF to_regclass('public.booking_settings') IS NOT NULL THEN RAISE EXCEPTION 'STOP: booking_settings already exists'; END IF;
END $preflight$;

-- Admin settings: one row. Time zone and slot length are fixed by constraint.
CREATE FUNCTION public.booking_hours_valid(h jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE k text; r jsonb; s time; e time; last_end time;
BEGIN
  IF h IS NULL OR jsonb_typeof(h) <> 'object' THEN RETURN false; END IF;
  FOR k IN SELECT jsonb_object_keys(h) LOOP
    IF k !~ '^[0-6]$' OR jsonb_typeof(h -> k) <> 'array' THEN RETURN false; END IF;
    last_end := NULL;
    FOR r IN SELECT t.value FROM jsonb_array_elements(h -> k) AS t(value) ORDER BY t.value ->> 'start' LOOP
      IF jsonb_typeof(r) <> 'object' OR (r ->> 'start') !~ '^([01][0-9]|2[0-3]):[03]0$' OR (r ->> 'end') !~ '^([01][0-9]|2[0-3]):[03]0$' THEN RETURN false; END IF;
      s := (r ->> 'start')::time; e := (r ->> 'end')::time;
      IF e <= s OR (last_end IS NOT NULL AND s < last_end) THEN RETURN false; END IF;
      last_end := e;
    END LOOP;
  END LOOP;
  RETURN true;
END $$;

CREATE TABLE public.booking_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  tz text NOT NULL DEFAULT 'America/New_York' CHECK (tz = 'America/New_York'),
  slot_minutes integer NOT NULL DEFAULT 30 CHECK (slot_minutes = 30),
  min_notice_minutes integer NOT NULL DEFAULT 240 CHECK (min_notice_minutes BETWEEN 0 AND 43200),
  meeting_link text NOT NULL DEFAULT '' CHECK (meeting_link = '' OR (length(meeting_link) <= 300 AND meeting_link ~ '^https://[^[:space:]<>"''\\]+$')),
  weekly_hours jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (public.booking_hours_valid(weekly_hours)),
  blocked_dates date[] NOT NULL DEFAULT '{}',
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.booking_settings (id) VALUES (true);
REVOKE ALL ON TABLE public.booking_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.booking_settings TO authenticated;
GRANT ALL ON public.booking_settings TO service_role;
ALTER TABLE public.booking_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY booking_settings_admin_read ON public.booking_settings FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY security_session_max ON public.booking_settings AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.security_session_valid())) WITH CHECK ((select public.security_session_valid()));

-- call_requests: additive columns and wider checks. Old rows (New/Contacted/Done, window fields) are untouched.
ALTER TABLE public.call_requests
  ADD COLUMN slot_start timestamptz,
  ADD COLUMN meeting_link text,
  ADD COLUMN rescheduled_from uuid REFERENCES public.call_requests(id) ON DELETE SET NULL,
  ADD COLUMN cancelled_at timestamptz;
ALTER TABLE public.call_requests DROP CONSTRAINT call_requests_status_check;
ALTER TABLE public.call_requests ADD CONSTRAINT call_requests_status_check CHECK (status IN ('New','Contacted','Done','Booked','NoShow','Cancelled'));
ALTER TABLE public.call_requests DROP CONSTRAINT call_requests_topic_check;
ALTER TABLE public.call_requests ADD CONSTRAINT call_requests_topic_check CHECK (topic IN ('free audit review','pricing','billing services','other','review call','onboarding call'));
ALTER TABLE public.call_requests ADD CONSTRAINT call_requests_slot_grid CHECK (slot_start IS NULL OR extract(epoch FROM slot_start) % 1800 = 0);
ALTER TABLE public.call_requests ADD CONSTRAINT call_requests_booked_has_slot CHECK (status <> 'Booked' OR slot_start IS NOT NULL);
-- One booking per slot, and one upcoming call per practice (per user when there is no practice).
CREATE UNIQUE INDEX call_requests_one_booked_slot ON public.call_requests (slot_start) WHERE status = 'Booked';
CREATE UNIQUE INDEX call_requests_one_booked_per_org ON public.call_requests (org_id) WHERE status = 'Booked' AND org_id IS NOT NULL;
CREATE UNIQUE INDEX call_requests_one_booked_per_user ON public.call_requests (user_id) WHERE status = 'Booked' AND org_id IS NULL;
CREATE INDEX call_requests_slot_idx ON public.call_requests (slot_start) WHERE slot_start IS NOT NULL;

-- Open slots from weekly hours minus blocked dates, booked slots, past times and minimum notice. Internal only.
CREATE FUNCTION public.booking_open_slots(p_from date, p_to date) RETURNS SETOF timestamptz
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s booking_settings; d date; rng jsonb; t timestamptz; stop timestamptz;
BEGIN
  SELECT * INTO s FROM booking_settings;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 62 THEN RAISE EXCEPTION 'INVALID_WINDOW' USING errcode = '22023'; END IF;
  FOR d IN SELECT g::date FROM generate_series(p_from, p_to, interval '1 day') g LOOP
    CONTINUE WHEN d = ANY (s.blocked_dates);
    FOR rng IN SELECT x.value FROM jsonb_array_elements(coalesce(s.weekly_hours -> (extract(dow FROM d)::int)::text, '[]'::jsonb)) AS x(value) ORDER BY x.value ->> 'start' LOOP
      t := (d + (rng ->> 'start')::time) AT TIME ZONE s.tz;
      stop := (d + (rng ->> 'end')::time) AT TIME ZONE s.tz;
      WHILE t + interval '30 minutes' <= stop LOOP
        IF t >= now() + make_interval(mins => s.min_notice_minutes)
           AND NOT EXISTS (SELECT 1 FROM call_requests c WHERE c.slot_start = t AND c.status = 'Booked') THEN
          RETURN NEXT t;
        END IF;
        t := t + interval '30 minutes';
      END LOOP;
    END LOOP;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.booking_open_slots(date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_open_slots(date, date) TO service_role;

CREATE FUNCTION public.booking_availability(p_from date, p_to date, p_org uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.feature_enabled('call_requests', p_org) THEN RAISE EXCEPTION 'FEATURE_OFF' USING errcode = 'P0403'; END IF;
  RETURN jsonb_build_object(
    'slots', (SELECT coalesce(jsonb_agg(to_char(x AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"') ORDER BY x), '[]'::jsonb) FROM public.booking_open_slots(p_from, p_to) x),
    'tz', (SELECT tz FROM booking_settings));
END $$;
REVOKE ALL ON FUNCTION public.booking_availability(date, date, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_availability(date, date, uuid) TO service_role;

-- Queues the fixed booking emails. The practice copy goes only to the signed-in account's own address; the typed contact
-- email stays contact information. Team copies go to the team inbox. Free text never enters the outbox data.
CREATE FUNCTION public.booking_queue_emails(p_id uuid, p_event text, p_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r call_requests; v_to text; v_data jsonb; s booking_settings;
BEGIN
  IF p_event NOT IN ('booked', 'rescheduled', 'cancelled') THEN RAISE EXCEPTION 'INVALID_EVENT'; END IF;
  SELECT * INTO r FROM call_requests WHERE id = p_id;
  SELECT * INTO s FROM booking_settings;
  v_data := jsonb_build_object(
    'booking_when', to_char(r.slot_start AT TIME ZONE s.tz, 'Dy, Mon FMDD, YYYY "at" FMHH12:MI AM') || ' ET',
    'booking_practice', r.practice_name,
    'booking_link', coalesce(r.meeting_link, ''));
  SELECT lower(u.email) INTO v_to FROM auth.users u WHERE u.id = p_user;
  IF v_to IS NOT NULL THEN
    INSERT INTO email_outbox (org_id, to_email, template, data, dedupe_key, status)
    VALUES (r.org_id, v_to, 'call_' || p_event || '_practice', v_data, 'call-' || p_event || '-practice:' || r.id, 'pending') ON CONFLICT (dedupe_key) DO NOTHING;
  END IF;
  INSERT INTO email_outbox (org_id, to_email, template, data, dedupe_key, status)
  VALUES (r.org_id, 'info@revcontrolai.com', 'call_' || p_event || '_team', v_data, 'call-' || p_event || '-team:' || r.id, 'pending') ON CONFLICT (dedupe_key) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.booking_queue_emails(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_queue_emails(uuid, text, uuid) TO service_role;

-- Book a slot. The caller (server, service role) verifies the session first and supplies p_user and p_org.
CREATE FUNCTION public.call_book(p jsonb, p_org uuid, p_user uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r call_requests; s booking_settings; v_slot timestamptz := (p ->> 'slot')::timestamptz; v_cname text;
BEGIN
  IF p_user IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED' USING errcode = 'P0401'; END IF;
  IF NOT public.feature_enabled('call_requests', p_org) THEN RAISE EXCEPTION 'FEATURE_OFF' USING errcode = 'P0403'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('call-key:' || (p ->> 'submission_key')));
  PERFORM pg_advisory_xact_lock(hashtext('call-owner:' || coalesce(p_org::text, p_user::text)));
  SELECT * INTO r FROM call_requests WHERE submission_key = p ->> 'submission_key';
  IF FOUND THEN
    IF r.user_id IS DISTINCT FROM p_user OR r.slot_start IS DISTINCT FROM v_slot THEN RAISE EXCEPTION 'INVALID_RETRY'; END IF;
    RETURN r.id;
  END IF;
  -- An unmarked call whose time has passed must never block a new booking.
  UPDATE call_requests SET status = 'Done' WHERE status = 'Booked' AND slot_start + interval '30 minutes' <= now()
    AND ((p_org IS NOT NULL AND org_id = p_org) OR (p_org IS NULL AND user_id = p_user));
  IF (SELECT count(*) FROM call_requests WHERE user_id = p_user AND slot_start IS NOT NULL AND rescheduled_from IS NULL
        AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') >= 3 THEN
    RAISE EXCEPTION 'RATE_LIMIT' USING errcode = 'P0429';
  END IF;
  SELECT * INTO s FROM booking_settings;
  IF NOT EXISTS (SELECT 1 FROM public.booking_open_slots((v_slot AT TIME ZONE s.tz)::date, (v_slot AT TIME ZONE s.tz)::date) x WHERE x = v_slot) THEN
    RAISE EXCEPTION 'SLOT_UNAVAILABLE' USING errcode = 'P0409';
  END IF;
  BEGIN
    INSERT INTO call_requests (org_id, user_id, name, practice_name, email, phone, preferred_day, window_start, window_end, timezone, topic, status, submission_key, slot_start, meeting_link)
    VALUES (p_org, p_user, p ->> 'name', p ->> 'practice', lower(p ->> 'email'), p ->> 'phone',
      (v_slot AT TIME ZONE s.tz)::date, (v_slot AT TIME ZONE s.tz)::time, (v_slot AT TIME ZONE s.tz)::time + interval '30 minutes', s.tz,
      p ->> 'topic', 'Booked', p ->> 'submission_key', v_slot, nullif(s.meeting_link, ''))
    RETURNING * INTO r;
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS v_cname = CONSTRAINT_NAME;
    IF v_cname LIKE 'call_requests_one_booked_per_%' THEN RAISE EXCEPTION 'ALREADY_BOOKED' USING errcode = 'P0410'; END IF;
    RAISE EXCEPTION 'SLOT_UNAVAILABLE' USING errcode = 'P0409';
  END;
  IF p_org IS NOT NULL THEN
    -- Same lead rule as booking-webhook: never move a later stage back to call_booked.
    UPDATE organizations SET call_booked_at = r.slot_start,
      lead_status = CASE WHEN lead_status IN ('tier2_requested', 'tier2_delivered') THEN lead_status ELSE 'call_booked' END
    WHERE id = p_org;
    INSERT INTO audit_log (actor_id, org_id, action, entity, entity_id) VALUES (p_user, p_org, 'call_booked', 'organizations', p_org);
  END IF;
  INSERT INTO audit_log (actor_id, org_id, action, entity, entity_id) VALUES (p_user, p_org, 'call_request_booked', 'call_requests', r.id);
  PERFORM public.booking_queue_emails(r.id, 'booked', p_user);
  RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.call_book(jsonb, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_book(jsonb, uuid, uuid) TO service_role;

-- Move a booked call to another slot: the old row is cancelled (freeing its slot) and a new Booked row replaces it.
CREATE FUNCTION public.call_reschedule(p_id uuid, p jsonb, p_org uuid, p_user uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o call_requests; r call_requests; s booking_settings; v_slot timestamptz := (p ->> 'slot')::timestamptz; v_cname text;
BEGIN
  IF p_user IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED' USING errcode = 'P0401'; END IF;
  IF NOT public.feature_enabled('call_requests', p_org) THEN RAISE EXCEPTION 'FEATURE_OFF' USING errcode = 'P0403'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('call-key:' || (p ->> 'submission_key')));
  PERFORM pg_advisory_xact_lock(hashtext('call-owner:' || coalesce(p_org::text, p_user::text)));
  SELECT * INTO r FROM call_requests WHERE submission_key = p ->> 'submission_key';
  IF FOUND THEN
    IF r.user_id IS DISTINCT FROM p_user OR r.slot_start IS DISTINCT FROM v_slot OR r.rescheduled_from IS DISTINCT FROM p_id THEN RAISE EXCEPTION 'INVALID_RETRY'; END IF;
    RETURN r.id;
  END IF;
  SELECT * INTO o FROM call_requests WHERE id = p_id AND status = 'Booked' AND slot_start + interval '30 minutes' > now()
    AND ((p_org IS NOT NULL AND org_id = p_org) OR user_id = p_user) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CALL_NOT_FOUND' USING errcode = 'P0404'; END IF;
  IF (SELECT count(*) FROM call_requests WHERE user_id = p_user AND rescheduled_from IS NOT NULL
        AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') >= 10 THEN
    RAISE EXCEPTION 'RATE_LIMIT' USING errcode = 'P0429';
  END IF;
  SELECT * INTO s FROM booking_settings;
  IF v_slot = o.slot_start OR NOT EXISTS (SELECT 1 FROM public.booking_open_slots((v_slot AT TIME ZONE s.tz)::date, (v_slot AT TIME ZONE s.tz)::date) x WHERE x = v_slot) THEN
    RAISE EXCEPTION 'SLOT_UNAVAILABLE' USING errcode = 'P0409';
  END IF;
  UPDATE call_requests SET status = 'Cancelled', cancelled_at = now() WHERE id = o.id;
  BEGIN
    INSERT INTO call_requests (org_id, user_id, name, practice_name, email, phone, preferred_day, window_start, window_end, timezone, topic, status, submission_key, slot_start, meeting_link, rescheduled_from)
    VALUES (o.org_id, o.user_id, o.name, o.practice_name, o.email, o.phone,
      (v_slot AT TIME ZONE s.tz)::date, (v_slot AT TIME ZONE s.tz)::time, (v_slot AT TIME ZONE s.tz)::time + interval '30 minutes', s.tz,
      o.topic, 'Booked', p ->> 'submission_key', v_slot, nullif(s.meeting_link, ''), o.id)
    RETURNING * INTO r;
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS v_cname = CONSTRAINT_NAME;
    RAISE EXCEPTION 'SLOT_UNAVAILABLE' USING errcode = 'P0409';
  END;
  IF o.org_id IS NOT NULL THEN UPDATE organizations SET call_booked_at = r.slot_start WHERE id = o.org_id; END IF;
  INSERT INTO audit_log (actor_id, org_id, action, entity, entity_id) VALUES (p_user, o.org_id, 'call_request_rescheduled', 'call_requests', r.id);
  PERFORM public.booking_queue_emails(r.id, 'rescheduled', p_user);
  RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.call_reschedule(uuid, jsonb, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_reschedule(uuid, jsonb, uuid, uuid) TO service_role;

CREATE FUNCTION public.call_cancel(p_id uuid, p_org uuid, p_user uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o call_requests;
BEGIN
  IF p_user IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED' USING errcode = 'P0401'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('call-owner:' || coalesce(p_org::text, p_user::text)));
  SELECT * INTO o FROM call_requests WHERE id = p_id AND status = 'Booked' AND slot_start + interval '30 minutes' > now()
    AND ((p_org IS NOT NULL AND org_id = p_org) OR user_id = p_user) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CALL_NOT_FOUND' USING errcode = 'P0404'; END IF;
  UPDATE call_requests SET status = 'Cancelled', cancelled_at = now() WHERE id = o.id;
  INSERT INTO audit_log (actor_id, org_id, action, entity, entity_id) VALUES (p_user, o.org_id, 'call_request_cancelled_by_user', 'call_requests', o.id);
  PERFORM public.booking_queue_emails(o.id, 'cancelled', p_user);
  RETURN o.id;
END $$;
REVOKE ALL ON FUNCTION public.call_cancel(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_cancel(uuid, uuid, uuid) TO service_role;

-- Admin outcome for a booked call (status trigger writes the audit entry).
CREATE FUNCTION public.call_set_status(p_id uuid, p_status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  IF p_status NOT IN ('Done', 'NoShow') THEN RAISE EXCEPTION 'INVALID_STATUS' USING errcode = '22023'; END IF;
  UPDATE call_requests SET status = p_status WHERE id = p_id AND status = 'Booked';
  IF NOT FOUND THEN RAISE EXCEPTION 'CALL_NOT_FOUND' USING errcode = 'P0404'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.call_set_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.call_set_status(uuid, text) TO authenticated, service_role;

-- Admin booking settings: fresh step-up, admin only, validated, logged.
CREATE FUNCTION public.booking_settings_save(p jsonb) RETURNS void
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

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('41dd0cdaa744b55403f2aef0f38433afbc076b60e74e8cbd6f7ec875d091551c', 1797683492601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM '41dd0cdaa744b55403f2aef0f38433afbc076b60e74e8cbd6f7ec875d091551c' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 200 THEN RAISE EXCEPTION 'STOP: 0199 must be the latest migration'; END IF;
  IF EXISTS (SELECT 1 FROM public.call_requests WHERE status IN ('Booked','NoShow','Cancelled') OR topic IN ('review call','onboarding call') OR slot_start IS NOT NULL) THEN RAISE EXCEPTION 'STOP: booking rows exist; export them before undo'; END IF;
END $undo_guard$;
DROP FUNCTION public.booking_settings_save(jsonb);
DROP FUNCTION public.call_set_status(uuid, text);
DROP FUNCTION public.call_cancel(uuid, uuid, uuid);
DROP FUNCTION public.call_reschedule(uuid, jsonb, uuid, uuid);
DROP FUNCTION public.call_book(jsonb, uuid, uuid);
DROP FUNCTION public.booking_queue_emails(uuid, text, uuid);
DROP FUNCTION public.booking_availability(date, date, uuid);
DROP FUNCTION public.booking_open_slots(date, date);
DROP INDEX public.call_requests_slot_idx;
DROP INDEX public.call_requests_one_booked_per_user;
DROP INDEX public.call_requests_one_booked_per_org;
DROP INDEX public.call_requests_one_booked_slot;
ALTER TABLE public.call_requests DROP CONSTRAINT call_requests_booked_has_slot;
ALTER TABLE public.call_requests DROP CONSTRAINT call_requests_slot_grid;
ALTER TABLE public.call_requests DROP CONSTRAINT call_requests_topic_check;
ALTER TABLE public.call_requests ADD CONSTRAINT call_requests_topic_check CHECK (topic IN ('free audit review','pricing','billing services','other'));
ALTER TABLE public.call_requests DROP CONSTRAINT call_requests_status_check;
ALTER TABLE public.call_requests ADD CONSTRAINT call_requests_status_check CHECK (status IN ('New','Contacted','Done'));
ALTER TABLE public.call_requests DROP COLUMN cancelled_at, DROP COLUMN rescheduled_from, DROP COLUMN meeting_link, DROP COLUMN slot_start;
DROP TABLE public.booking_settings;
DROP FUNCTION public.booking_hours_valid(jsonb);
DELETE FROM public.email_outbox WHERE template IN ('call_booked_practice','call_booked_team','call_rescheduled_practice','call_rescheduled_team','call_cancelled_practice','call_cancelled_team');
DELETE FROM drizzle.__drizzle_migrations WHERE hash='41dd0cdaa744b55403f2aef0f38433afbc076b60e74e8cbd6f7ec875d091551c' AND created_at=1797683492601;
COMMIT;
*/
