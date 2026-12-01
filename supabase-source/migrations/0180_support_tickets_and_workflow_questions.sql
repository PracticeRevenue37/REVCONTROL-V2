-- 1. Admin settings for support business hours & US federal holidays
INSERT INTO public.engine_settings (key, value, description)
VALUES
  (
    'support.business_hours',
    '{"timezone":"America/New_York","days":[1,2,3,4,5],"start_hour":9,"start_minute":0,"end_hour":18,"end_minute":0}'::jsonb,
    'Support ticket SLA business hours (ISO weekdays 1=Mon..7=Sun, IANA timezone).'
  ),
  (
    'support.federal_holidays',
    '["2026-01-01","2026-01-19","2026-02-16","2026-05-25","2026-06-19","2026-07-03","2026-09-07","2026-10-12","2026-11-11","2026-11-26","2026-12-25","2027-01-01","2027-01-18","2027-02-15","2027-05-31","2027-06-18","2027-07-05","2027-09-06","2027-10-11","2027-11-11","2027-11-25","2027-12-24"]'::jsonb,
    'US federal holiday dates (YYYY-MM-DD) excluded from support SLA due times.'
  )
ON CONFLICT (key) DO NOTHING;

-- 2. Business-hours SLA due-time calculator (DST-aware in configured timezone)
CREATE OR REPLACE FUNCTION public.support_due_at(p_from timestamptz, p_priority text)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg jsonb;
  v_hol jsonb;
  v_tz text;
  v_days int[];
  v_start_min int;
  v_end_min int;
  v_daily_min int;
  v_rem int;
  v_local timestamp;
  v_date date;
  v_cur_min int;
  v_avail int;
  v_guard int := 0;
BEGIN
  SELECT value INTO v_cfg FROM public.engine_settings WHERE key = 'support.business_hours';
  SELECT value INTO v_hol FROM public.engine_settings WHERE key = 'support.federal_holidays';

  v_tz := coalesce(nullif(trim(v_cfg->>'timezone'), ''), 'America/New_York');
  SELECT coalesce(array_agg(x::int), ARRAY[1,2,3,4,5]) INTO v_days
  FROM jsonb_array_elements_text(coalesce(v_cfg->'days', '[1,2,3,4,5]'::jsonb)) x;
  v_start_min := coalesce((v_cfg->>'start_hour')::int, 9) * 60 + coalesce((v_cfg->>'start_minute')::int, 0);
  v_end_min   := coalesce((v_cfg->>'end_hour')::int, 18) * 60 + coalesce((v_cfg->>'end_minute')::int, 0);
  IF v_end_min <= v_start_min THEN
    v_start_min := 9 * 60;
    v_end_min := 18 * 60;
  END IF;
  v_daily_min := greatest(60, v_end_min - v_start_min);

  v_rem := CASE lower(coalesce(p_priority, 'normal'))
    WHEN 'urgent' THEN 4 * 60
    WHEN 'high'   THEN 1 * v_daily_min
    WHEN 'low'    THEN 5 * v_daily_min
    ELSE               3 * v_daily_min
  END;

  v_local := coalesce(p_from, now()) AT TIME ZONE v_tz;
  v_date := v_local::date;
  v_cur_min := extract(hour FROM v_local)::int * 60
             + extract(minute FROM v_local)::int
             + CASE WHEN extract(second FROM v_local) > 0 THEN 1 ELSE 0 END;

  WHILE v_guard < 120 LOOP
    v_guard := v_guard + 1;
    IF NOT (extract(isodow FROM v_date)::int = ANY (v_days))
       OR coalesce(v_hol, '[]'::jsonb) ? to_char(v_date, 'YYYY-MM-DD')
       OR v_cur_min >= v_end_min
    THEN
      v_date := v_date + 1;
      v_cur_min := v_start_min;
      CONTINUE;
    END IF;
    IF v_cur_min < v_start_min THEN
      v_cur_min := v_start_min;
    END IF;
    v_avail := v_end_min - v_cur_min;
    IF v_rem <= v_avail THEN
      v_cur_min := v_cur_min + v_rem;
      RETURN make_timestamp(
        extract(year FROM v_date)::int,
        extract(month FROM v_date)::int,
        extract(day FROM v_date)::int,
        v_cur_min / 60,
        v_cur_min % 60,
        0
      ) AT TIME ZONE v_tz;
    END IF;
    v_rem := v_rem - v_avail;
    v_date := v_date + 1;
    v_cur_min := v_start_min;
  END LOOP;

  RETURN make_timestamp(
    extract(year FROM v_date)::int,
    extract(month FROM v_date)::int,
    extract(day FROM v_date)::int,
    v_end_min / 60,
    v_end_min % 60,
    0
  ) AT TIME ZONE v_tz;
END $$;

REVOKE EXECUTE ON FUNCTION public.support_due_at(timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.support_due_at(timestamptz, text) TO authenticated, service_role;

-- 3. Extend support_tickets additively (existing RLS & column update grants preserved)
CREATE SEQUENCE IF NOT EXISTS public.support_ticket_number_seq START 1001;
GRANT USAGE, SELECT ON SEQUENCE public.support_ticket_number_seq TO authenticated, service_role;

ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS ticket_number bigint DEFAULT nextval('public.support_ticket_number_seq'),
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_name text,
  ADD COLUMN IF NOT EXISTS due_at timestamptz,
  ADD COLUMN IF NOT EXISTS overdue_reminded_at timestamptz;

-- Backfill existing rows; drop old status constraint before updating 'answered' -> 'waiting_on_client'
WITH ordered AS (
  SELECT id, nextval('public.support_ticket_number_seq') AS num
  FROM public.support_tickets
  WHERE ticket_number IS NULL
  ORDER BY created_at ASC, id ASC
)
UPDATE public.support_tickets t
SET ticket_number = ordered.num
FROM ordered
WHERE t.id = ordered.id;

ALTER TABLE public.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_status_check;

UPDATE public.support_tickets
SET status = 'waiting_on_client'
WHERE status = 'answered';

DO $$
DECLARE
  v_bad int;
BEGIN
  SELECT count(*) INTO v_bad
  FROM public.support_tickets
  WHERE status NOT IN ('open', 'in_progress', 'waiting_on_client', 'resolved', 'closed');
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'Unexpected support_tickets status values found: %', v_bad;
  END IF;
END $$;

UPDATE public.support_tickets
SET due_at = public.support_due_at(created_at, priority)
WHERE due_at IS NULL;

ALTER TABLE public.support_tickets
  ADD CONSTRAINT support_tickets_status_check
  CHECK (status IN ('open', 'in_progress', 'waiting_on_client', 'resolved', 'closed'));

ALTER TABLE public.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_category_check;
ALTER TABLE public.support_tickets
  ADD CONSTRAINT support_tickets_category_check
  CHECK (category IN ('general', 'upload', 'report', 'billing', 'account', 'technical'));

ALTER TABLE public.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_priority_check;
ALTER TABLE public.support_tickets
  ADD CONSTRAINT support_tickets_priority_check
  CHECK (priority IN ('urgent', 'high', 'normal', 'low'));

CREATE UNIQUE INDEX IF NOT EXISTS support_tickets_ticket_number_uidx
  ON public.support_tickets (ticket_number);
CREATE INDEX IF NOT EXISTS support_tickets_assigned_to_idx
  ON public.support_tickets (assigned_to);
CREATE INDEX IF NOT EXISTS support_tickets_overdue_idx
  ON public.support_tickets (due_at)
  WHERE status IN ('open', 'in_progress') AND overdue_reminded_at IS NULL;

-- Preserve F#3 column-level update restriction: direct UPDATE by authenticated is status-only
REVOKE UPDATE ON public.support_tickets FROM anon, authenticated;
GRANT UPDATE (status) ON public.support_tickets TO authenticated;

-- 4. Support ticket write guard + SLA calculation trigger (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.support_ticket_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_is_staff boolean := (current_user IN ('postgres', 'service_role') OR public.is_support_staff());
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.ticket_number IS NULL THEN
      NEW.ticket_number := nextval('public.support_ticket_number_seq');
    END IF;
    IF NOT v_is_staff THEN
      NEW.assigned_to := NULL;
      NEW.assigned_name := NULL;
      NEW.overdue_reminded_at := NULL;
    END IF;
    NEW.due_at := public.support_due_at(coalesce(NEW.created_at, now()), NEW.priority);
    RETURN NEW;
  END IF;

  IF NOT v_is_staff THEN
    IF OLD.status = 'closed' THEN
      RAISE EXCEPTION 'Closed tickets cannot be modified by practice users' USING errcode = '42501';
    END IF;
    IF NEW.status NOT IN ('open', 'resolved') THEN
      RAISE EXCEPTION 'Practice users may only mark tickets resolved or reopen them' USING errcode = '42501';
    END IF;
  END IF;

  IF NEW.priority IS DISTINCT FROM OLD.priority THEN
    NEW.due_at := public.support_due_at(OLD.created_at, NEW.priority);
    NEW.overdue_reminded_at := NULL;
  END IF;

  IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
    IF NEW.assigned_to IS NULL THEN
      NEW.assigned_name := NULL;
    ELSE
      SELECT full_name INTO NEW.assigned_name FROM public.profiles WHERE id = NEW.assigned_to;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS support_ticket_before_write_trg ON public.support_tickets;
CREATE TRIGGER support_ticket_before_write_trg
  BEFORE INSERT OR UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.support_ticket_before_write();

-- Update message trigger for 5 statuses (staff reply -> waiting_on_client; practice reply -> open)
CREATE OR REPLACE FUNCTION public.support_touch_ticket()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.support_tickets
  SET updated_at = now(),
      status = CASE
        WHEN NEW.is_staff THEN
          CASE WHEN status IN ('resolved', 'closed') THEN status ELSE 'waiting_on_client' END
        ELSE
          CASE WHEN status = 'closed' THEN 'closed' ELSE 'open' END
      END
  WHERE id = NEW.ticket_id;
  RETURN NEW;
END $$;

-- 5. Admin-only ticket triage RPC (writes to hash-chained audit_log)
CREATE OR REPLACE FUNCTION public.admin_update_support_ticket(
  p_ticket uuid,
  p_status text,
  p_priority text,
  p_category text,
  p_assigned_to uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_owner_name text;
BEGIN
  IF NOT public.is_support_staff() THEN
    RAISE EXCEPTION 'Forbidden' USING errcode = '42501';
  END IF;
  IF p_status NOT IN ('open', 'in_progress', 'waiting_on_client', 'resolved', 'closed') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;
  IF p_priority NOT IN ('urgent', 'high', 'normal', 'low') THEN
    RAISE EXCEPTION 'Invalid priority';
  END IF;
  IF p_category NOT IN ('general', 'upload', 'report', 'billing', 'account', 'technical') THEN
    RAISE EXCEPTION 'Invalid category';
  END IF;
  IF p_assigned_to IS NOT NULL THEN
    SELECT full_name INTO v_owner_name
    FROM public.profiles
    WHERE id = p_assigned_to AND role = 'admin' AND deactivated_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Assigned owner must be an active admin';
    END IF;
  END IF;

  UPDATE public.support_tickets
  SET status = p_status,
      priority = p_priority,
      category = p_category,
      assigned_to = p_assigned_to,
      assigned_name = v_owner_name,
      updated_at = now()
  WHERE id = p_ticket
  RETURNING org_id INTO v_org;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;

  INSERT INTO public.audit_log (org_id, actor_id, action, entity, entity_id)
  VALUES (v_org, auth.uid(), 'admin_update_support_ticket', 'support_tickets', p_ticket);
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_update_support_ticket(uuid, text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_support_ticket(uuid, text, text, text, uuid) TO authenticated, service_role;

-- 6. Service-only overdue reminder helpers (used by hourly job)
CREATE OR REPLACE FUNCTION public.support_overdue_for_reminder()
RETURNS TABLE(
  id uuid,
  org_id uuid,
  ticket_number bigint,
  subject text,
  due_at timestamptz,
  recipient_email text,
  timezone text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id,
    t.org_id,
    t.ticket_number,
    t.subject,
    t.due_at,
    coalesce(u.email::text, 'info@revcontrolai.com') AS recipient_email,
    coalesce(nullif(trim((SELECT value->>'timezone' FROM public.engine_settings WHERE key = 'support.business_hours')), ''), 'America/New_York') AS timezone
  FROM public.support_tickets t
  LEFT JOIN auth.users u ON u.id = t.assigned_to
  WHERE t.status IN ('open', 'in_progress')
    AND t.due_at IS NOT NULL
    AND t.due_at < now()
    AND t.overdue_reminded_at IS NULL
  ORDER BY t.due_at ASC
  LIMIT 50
$$;

REVOKE EXECUTE ON FUNCTION public.support_overdue_for_reminder() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_overdue_for_reminder() TO service_role;

CREATE OR REPLACE FUNCTION public.support_mark_overdue_reminded(p_ticket uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.support_tickets
  SET overdue_reminded_at = now()
  WHERE id = p_ticket AND overdue_reminded_at IS NULL
$$;

REVOKE EXECUTE ON FUNCTION public.support_mark_overdue_reminded(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_mark_overdue_reminded(uuid) TO service_role;

-- 7. Item 2: Add 6 workflow questions (first option = best practice) + equal-weight 0-100 scoring
INSERT INTO public.questionnaire_questions (id, position, question, options, feeds)
VALUES
  (
    'q11_rejection_turnaround', 11,
    'How fast are claim rejections corrected and resubmitted?',
    '[{"value":"24_48_hours","label":"Within 24-48 hours","points":0},{"value":"within_week","label":"Within a week","points":5},{"value":"not_tracked","label":"Not tracked","points":10}]'::jsonb,
    'workflow'
  ),
  (
    'q12_payment_fee_check', 12,
    'Are payments checked against the fee schedule?',
    '[{"value":"every_payment","label":"Every payment","points":0},{"value":"spot_checks","label":"Spot checks","points":5},{"value":"not_checked","label":"Not checked","points":10}]'::jsonb,
    'workflow'
  ),
  (
    'q13_charge_guideline_check', 13,
    'Are charges checked against payer guidelines (NCCI, LCD, payer policy) before submission?',
    '[{"value":"scrubber_every_claim","label":"Scrubber on every claim","points":0},{"value":"sometimes","label":"Sometimes","points":5},{"value":"no","label":"No","points":10}]'::jsonb,
    'coding'
  ),
  (
    'q14_insurance_ar_followup', 14,
    'How is insurance A/R followed up?',
    '[{"value":"weekly_by_bucket","label":"Weekly by aging bucket","points":0},{"value":"monthly","label":"Monthly","points":5},{"value":"when_time","label":"When time allows","points":10}]'::jsonb,
    'workflow'
  ),
  (
    'q15_patient_ar_handling', 15,
    'How is patient A/R handled?',
    '[{"value":"statements_30d_policy","label":"Statements every 30 days with a collections policy","points":0},{"value":"statements_only","label":"Statements only","points":5},{"value":"not_regularly","label":"Not regularly","points":10}]'::jsonb,
    'workflow'
  ),
  (
    'q16_adjustment_review', 16,
    'Who reviews adjustments and write-offs?',
    '[{"value":"approval_with_reason","label":"Approval with a reason code","points":0},{"value":"billing_staff","label":"Billing staff decide","points":5},{"value":"no_review","label":"No review","points":10}]'::jsonb,
    'workflow'
  )
ON CONFLICT (id) DO UPDATE
SET position = EXCLUDED.position,
    question = EXCLUDED.question,
    options = EXCLUDED.options,
    feeds = EXCLUDED.feeds;

-- Equal-weight 0-100 score across answered questions (legacy 10-question sum=100 stays exact;
-- new 16-question max=160 scales cleanly to 0-100 for new audits only; saved reports untouched).
CREATE OR REPLACE FUNCTION public.workflow_score(p_org uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    least(
      100,
      round(
        100.0 * sum((o->>'points')::numeric)
        / nullif(
            sum((SELECT max((mo->>'points')::numeric) FROM jsonb_array_elements(q.options) mo)),
            0
          )
      )
    )::int,
    0
  )
  FROM public.questionnaire_responses r
  CROSS JOIN public.questionnaire_questions q
  CROSS JOIN LATERAL jsonb_array_elements(q.options) o
  WHERE r.org_id = p_org AND o->>'value' = r.answers->>q.id
$$;