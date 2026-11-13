# Booking email and server report PDF

## Read-only findings
- Real uploads OFF. No native booking form or intake handler yet; current buttons open a configured calendar or show “not configured”. Only validation, 12 historical tests, OFF switch and SQL proposal exist.
- Live call_requests table/intake function absent: **no email sends now**. Confirmed team recipient: **revlensucontrolbilling@gmail.com**; no sender/provider change.
- Old proposal below queues TWO emails and retains CRM fields. Booking templates are missing, so applying it now could send generic incomplete mail. Undo leaves pending email jobs and needs explicit column-privilege revocation; conflict retries need identity checks.
- Isolated staging targets absent. No database/inbox tests run; live is not a substitute.

## Booking — code after go
- Native form at existing report booking entry points using current controls/Turnstile and business contact/day/window/timezone/topic fields. No CRM, calendar vendor, applicant email or unrelated homepage change. Omit free-message input/storage; reject unexpected fields/obvious patient identifiers. A business contact name cannot mechanically be guaranteed not to be a patient name.
- Server/client validation, origin/CAPTCHA and server-resolved identity/practice; existing OFF switch and three requests/email/UTC-day limit. Atomic request + one deduplicated team-email job + fixed hash-chain event. Exactly-once inbox delivery remains limited by provider idempotency.
- Shared branded email layout/current delivery, booking-only safe contact projection; no message/report/claims/amounts. After durable intake show: “Thanks — we've received your call request. Our team will confirm your preferred time.” Queueing is not delivery; retain visible retryable failures. Restricted Admin support visibility; no widened existing access.
- Files: validation/shared form, report entry points, registered intake, email templates/dispatch, tests and SQL review/undo/role matrix.
- Tests: validation/privacy, no CRM/applicant, OFF/CAPTCHA/origin/spoofing refusals, UTC rate/concurrent retry identity/single job, admin access, confirmation/failures/undo, synthetic 390/1024/1440. Real persistence/email evidence waits for isolated staging/allowlisted inbox.
- After code go prepare replacement complete SQL/undo removing CRM/applicant/message, correcting retry checks and cancelling pending jobs/revoking exact privileges on undo. Apply only after backup confirmation, full replacement SQL review, separate SQL go and isolated tests. Old SQL is evidence, not approved execution.

## Server report PDF — code after go
- Existing server pdf-lib/fontkit/bundled BAA/appeal fonts are suitable: no new vendor/host. They draw PDF, not React/CSS; content/scorecard/tables can match, but physical pagination/line breaks may differ. No alternative provider proposed.
- Accept identifiers only. Verify existing session/step-up/tenant/publication/correction/withdrawal/plan rules; load exact displayed authorized published version, never browser figures/branding/appendices or silent latest substitution. Preserve historical-export prohibition.
- Reuse shared model/buildRcmReport, inventory static web sections to avoid print-mapper omissions. Measured wrapping, repeated table headers, continuations, page numbers, §/dashes and unsupported-glyph refusal; screen editing/filter controls excluded.
- Preserve server Free trimming, restricted appendix exclusion, paid/PHI/masking/Tier1 gates, all Appendix A rows, recorded-variance top-25 Appendix B and existing note. No recalculated money. Generate on demand without retention; log authorized report/version release before returning bytes, audit failure blocks release (not proof browser saved it).
- **SQL blocker:** installed appendix RPC checks step-up/PHI but reads current findings/claim rows, not published snapshots, and lacks explicit Free/publication gates. Full version fidelity needs reviewed version-bound snapshot/export-bundle SQL/undo, separate backup/go and isolated tests. No engine/math/existing RLS change; never invent old snapshots or attach live rows to an old version. Renderer can proceed independently; complete production acceptance waits.
- Sample after go: select eligible Summit published version through authorized flow, not fictional hearing/held report. Nov4 run a23b2346 v7 ($22,403.40) was found read-only, not proven latest eligible. Missing version-bound appendix evidence blocks full sample. Inspect every page/text. Tests: exact figures/headings/scorecard/static sections, Free exclusion, auth/tenant/step-up/stale/withdrawal, appendix binding/top25/note, Unicode/wrapping/page numbers, MIME/download/audit failure.
- Files: registered server PDF handler/renderer, existing download controls/model/tests and reviewed SQL if needed. Existing server usage measured; no new service fee. No code/tests/PDF generation yet.

## Current pending SQL — UNAPPLIED, obsolete for Sir's new decision

```sql
-- UNAPPLIED. Needs Fiza's separate "SQL go". Feature remains OFF: no call_requests flag row is created.
CREATE TABLE public.call_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  user_id uuid,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  practice_name text NOT NULL CHECK (length(practice_name) BETWEEN 1 AND 200),
  email text NOT NULL CHECK (email = lower(email) AND length(email) <= 254),
  phone text NOT NULL CHECK (length(phone) BETWEEN 7 AND 30),
  preferred_day date NOT NULL,
  window_start time NOT NULL,
  window_end time NOT NULL CHECK (window_end > window_start),
  timezone text NOT NULL CHECK (length(timezone) BETWEEN 1 AND 100),
  topic text NOT NULL CHECK (topic IN ('free audit review','pricing','billing services','other')),
  message text NOT NULL DEFAULT '' CHECK (length(message) <= 500),
  status text NOT NULL DEFAULT 'New' CHECK (status IN ('New','Contacted','Done')),
  submission_key text NOT NULL UNIQUE CHECK (length(submission_key) BETWEEN 16 AND 100),
  crm_status text NOT NULL DEFAULT 'pending' CHECK (crm_status IN ('pending','sent','failed','skipped_test','skipped_nonproduction','not_configured')),
  crm_record_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE (status, updated_at) ON public.call_requests TO authenticated;
GRANT ALL ON public.call_requests TO service_role;
ALTER TABLE public.call_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY call_requests_admin_read ON public.call_requests FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY call_requests_admin_status ON public.call_requests FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY security_session_max ON public.call_requests AS RESTRICTIVE FOR ALL TO authenticated USING (public.security_session_valid()) WITH CHECK (public.security_session_valid());

-- Server-only atomic intake: flag + 3/email/UTC-day + row + team/applicant outbox + hash-chained audit entry.
CREATE FUNCTION public.call_request_submit(p jsonb, p_org uuid, p_user uuid, p_base text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r call_requests; d jsonb;
BEGIN
  IF NOT public.feature_enabled('call_requests', p_org) THEN RAISE EXCEPTION 'FEATURE_OFF' USING errcode='P0403'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('call-request:' || lower(p->>'email') || ':' || (now() AT TIME ZONE 'UTC')::date));
  SELECT * INTO r FROM call_requests WHERE submission_key=p->>'submission_key';
  IF FOUND THEN
    IF r.email IS DISTINCT FROM lower(p->>'email') OR r.org_id IS DISTINCT FROM p_org OR r.user_id IS DISTINCT FROM p_user THEN RAISE EXCEPTION 'INVALID_RETRY'; END IF;
    RETURN r.id;
  END IF;
  IF (SELECT count(*) FROM call_requests WHERE email=lower(p->>'email') AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') >= 3 THEN RAISE EXCEPTION 'RATE_LIMIT' USING errcode='P0429'; END IF;
  INSERT INTO call_requests(org_id,user_id,name,practice_name,email,phone,preferred_day,window_start,window_end,timezone,topic,message,submission_key)
  VALUES(p_org,p_user,p->>'name',p->>'practice',lower(p->>'email'),p->>'phone',(p->>'day')::date,(p->>'start')::time,(p->>'end')::time,p->>'timezone',p->>'topic',coalesce(p->>'message',''),p->>'submission_key')
  ON CONFLICT(submission_key) DO NOTHING RETURNING * INTO r;
  IF r.id IS NULL THEN SELECT * INTO r FROM call_requests WHERE submission_key=p->>'submission_key'; RETURN r.id; END IF;
  d := jsonb_build_object('request_id',r.id,'name',r.name,'practice',r.practice_name,'email',r.email,'phone',r.phone,'day',r.preferred_day,'start',to_char(r.window_start,'HH24:MI'),'end',to_char(r.window_end,'HH24:MI'),'timezone',r.timezone,'topic',r.topic,'admin_url',CASE WHEN p_org IS NULL THEN p_base||'/admin/support?call='||r.id ELSE p_base||'/admin/orgs/'||p_org END);
  INSERT INTO email_outbox(org_id,to_email,template,data,dedupe_key,status) VALUES
    (p_org,'revlensucontrolbilling@gmail.com','call_request_team',d,'call-team:'||r.id,'pending'),
    (p_org,r.email,'call_request_confirmation',d - 'admin_url' - 'phone','call-confirm:'||r.id,'pending');
  INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(p_user,p_org,'call_request_created','call_requests',r.id);
  RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.call_request_submit(jsonb,uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.call_request_submit(jsonb,uuid,uuid,text) TO service_role;

CREATE FUNCTION public.call_request_status_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.updated_at := now();
    INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(auth.uid(),NEW.org_id,'call_request_'||lower(NEW.status),'call_requests',NEW.id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER call_requests_status_audit BEFORE UPDATE OF status ON public.call_requests FOR EACH ROW EXECUTE FUNCTION public.call_request_status_audit();
REVOKE ALL ON FUNCTION public.call_request_status_audit() FROM PUBLIC, anon, authenticated;```

## Current undo — UNAPPLIED, incomplete for queued delivery/column privileges

```sql
-- Undo for CALL_REQUESTS_PROPOSED_2026-11-10.sql. Stops intake and preserves request rows/outbound history.
-- Sent emails or CRM records cannot be recalled by database rollback.
REVOKE EXECUTE ON FUNCTION public.call_request_submit(jsonb,uuid,uuid,text) FROM service_role;
DROP TRIGGER call_requests_status_audit ON public.call_requests;
REVOKE SELECT, UPDATE ON public.call_requests FROM authenticated;
COMMENT ON TABLE public.call_requests IS 'DEPRECATED: call request intake rolled back; rows retained for audit history';```

## Approval boundary

Approve booking code, PDF code, or both explicitly. SQL application is a separate later approval after backup and isolated tests. No app code, new tests, PDF sample, sends, schema writes or publishing were performed in this review; only planning/standing-decision records were updated.
