# Booking team email and server report PDF

## Read-only findings

- Real uploads are OFF. No settings, SQL, emails, reports or publication were changed.
- **Book a call is not implemented as a native form yet.** Current report buttons open an external calendar if configured, otherwise show an unavailable-calendar message. Only validation helpers, 12 historical unit tests, an OFF switch entry and proposed SQL exist.
- The live `call_requests` table and `call_request_submit` function are absent. **It sends to nobody now.** The proposed team recipient is **revlensucontrolbilling@gmail.com**, now confirmed by Fiza; this does not change the owned-domain sender.
- The old proposal queues TWO emails (team and applicant), includes unused CRM columns, and lacks the requested email templates. Applying it now could produce generic emails with missing contact details. It must not be applied unchanged.
- Its undo retains request/history rows, but does not stop queued mail and may leave column-level update privileges. The submission-key conflict fallback also needs identity verification.
- Separate staging database/API targets are absent. Database integration tests and inbox delivery cannot be certified here; live is not a test substitute.

## 1. Booking implementation after code go

**Scope:** native Book a call form at existing report entry points; no new calendar vendor, CRM calls, applicant email or unrelated homepage changes.

- Reuse current fields and shared form/Turnstile controls: business contact name, practice, work email, phone, preferred day/time window/time zone and fixed topic. Omit free-message entry/storage from the revised proposal so no chart text is collected. Reject unexpected fields and obvious patient identifiers in contact fields; a human business contact name cannot be mechanically proved not to be a patient name.
- Validate client/server, same-origin and Turnstile; resolve signed-in identity/practice on the server. Keep the existing default-OFF switch and three accepted requests per normalized email per UTC day.
- Atomically store one request, create exactly one deduplicated team-email job, and append a fixed-code hash-chain event. Retry and concurrent submission tests must not create extra jobs. Reuse the existing branded email layout/delivery and preserve staging recipient allowlists. Do not promise exactly-once inbox delivery beyond the provider's supported idempotency guarantees.
- Email only validated business-contact/scheduling fields. No message, report, patient, claim, amounts or CRM payload. Add a narrowly scoped template projection, not a blanket expansion of all transactional templates.
- Show the existing confirmation only after durable intake succeeds: “Thanks — we've received your call request. Our team will confirm your preferred time.” Saving/queuing is not proof of inbox delivery; errors remain visible and retryable.
- Reuse restricted Admin support access for stored requests; no broader access to existing support data. Keep switch OFF; no publication.

**Files:** `src/lib/call-requests.ts`, shared call form, existing report entry points, registered server intake, `src/lib/email-templates.ts`, `src/backend/fns/send-email.server.ts`, focused tests, SQL review/undo and role-isolation matrix. Do not change unrelated CRM features.

**Tests:** contact validation/PHI projection, no applicant or CRM dispatch, OFF/CAPTCHA/origin rejection, identity spoofing, confirmation/error handling, third/fourth daily request, UTC reset, concurrent keys/identity conflicts, one outbox job, admin-only access, delivery failure and undo privileges. Offline tests plus synthetic 390/1024/1440 screens first; actual persisted intake/email evidence requires the isolated test project and allowlisted inbox.

**SQL approval:** after code go, prepare a replacement complete SQL and undo for review (no CRM fields, no applicant email, corrected retry identity checks and data-preserving stop/cancel/revoke undo). Before application: Fiza takes backup and confirms “backup done”, reviews replacement SQL and separately says “SQL go”; isolated checks must pass. The old SQL below is inspection evidence, NOT the approved forward migration.

## 2. Server report PDF after PDF code go

**Feasibility:** use existing `pdf-lib`, fontkit and bundled BAA/appeal fonts on the current server. No new vendor/host and no browser screenshot service. These tools draw a PDF directly: they can reproduce content, tables, scorecard and branding, but do not render React/CSS. Line breaks and physical pagination may differ. Screen interactions are excluded; every static report section must be inventoried so reusing today's print mapper does not silently omit web content.

- Accept only run/report/version identifiers. Authenticate and enforce existing verified session, fresh step-up, tenant, publication, correction/withdrawal and plan rules before loading data. Never accept browser numbers, appendix rows, plan flags or branding.
- Load the exact authorized version shown on the web; never silently substitute a newer version. Preserve the existing prohibition on historical export until separately approved.
- Reuse `buildRcmReport` and stored RCM models where applicable, with a static-section coverage test. Server drawing renderer adds measured wrapping, repeated table headings, continuation pages, scorecard, page numbers and bundled fonts supporting § and dashes. Unsupported glyphs fail clearly; no punctuation substitutions.
- Preserve Free trimming from the authorized server read and do not load restricted appendices for Free. Preserve paid/PHI access, masking, Tier 1 appendix eligibility, all Appendix A rows and Appendix B sorted by recorded variance, top 25, with its existing note. No recalculated money.
- Generate on demand without storing a PDF. Log authorized successful release with report/version identifiers before returning bytes; audit failure blocks release. Do not claim the browser saving a file can be verified by server logging.

**Blocking data-consistency issue:** the installed appendix RPC has step-up/PHI checks but reads current findings/claim rows, not immutable published-version rows; it also lacks explicit Free/publication gates. Therefore it cannot prove that old appendices match a published report. Do not silently attach live rows or reconstruct missing old snapshots. Review a version-bound snapshot/export bundle and its full SQL/undo before database approval; keep engine SQL/math and existing RLS unchanged. Until this is resolved, a full production PDF cannot be certified to meet the requested version guarantee.

**Sample:** after approval, use a specifically identified, eligible Summit published report, not the separate fictional hearing sample or unreleased run. Read-only inspection found published Summit run `a23b2346`, version 7 (4 Nov, headline $22,403.40), but that is not proof it is the latest eligible run. Select the eligible target through the same authorization flow; label the sample synthetic and inspect every generated page plus extracted text. If version-bound appendix evidence is absent, stop rather than invent it.

**Files/tests:** new registered server PDF handler and renderer; existing report download controls and shared report model; synthetic renderer/handler tests and report-section parity tests. Assert exact saved figures and headings, scorecard, Free detail exclusion, tenant/step-up/withdrawal/stale-version refusals, appendix version binding, top-25 selection/note, Unicode, wrapping/page counts, MIME/filename and fail-closed logging. Visually inspect all sample pages; test actual download/readback only in the permitted synthetic environment. No new paid service or hosting cost; current server usage increases, measured before acceptance.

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
