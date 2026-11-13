# Booking email and server report PDF

## Read-only result
- Real uploads are OFF; nothing applied, sent or published.
- No native Book a call form/handler exists yet. Current report buttons use a configured external calendar or show “not configured”. Validation helpers, 12 historical tests, default-OFF switch and proposed SQL exist.
- Live `call_requests` and `call_request_submit` are absent: **no email is sent now**. Fiza confirmed the proposed team inbox **revlensucontrolbilling@gmail.com**. Sender/provider remains unchanged; inbox delivery unverified.
- Old SQL below queues **two** emails, retains unused CRM fields and has no booking-specific templates in code. It must NOT be applied unchanged. Its undo does not cancel pending mail or explicitly revoke column privileges; conflict retries need stronger identity checks.
- Separate staging targets are absent. No database/inbox test can be certified; live is not a test substitute.

## Booking code plan — wait for go
1. Build the native form at existing report booking entry points, reusing controls/Turnstile and current business contact/scheduling fields. No calendar vendor, CRM, applicant email or unrelated homepage change. Omit free-text message input/storage; reject unexpected fields and obvious identifiers in contact fields. A typed business contact name cannot be mechanically guaranteed not to be a patient name.
2. Validate server/client, origin, CAPTCHA, identity and practice; preserve default-OFF switch and existing three-request/email/UTC-day limit. Atomically store one request, queue one deduplicated team email and append the fixed-code hash-chain event. Provider idempotency determines the remaining exactly-once delivery limit.
3. Reuse branded layout/current delivery with a narrow booking-only contact projection. No patient/claim/report/free text/amounts. Screen confirmation appears only after durable intake: “Thanks — we've received your call request. Our team will confirm your preferred time.” Queued is not inbox-delivered; failures stay visible/retryable.
4. Reuse restricted Admin support request visibility without widening existing access. Keep switches OFF; do not publish.

**Files:** call-request validation/shared form, report entry points, registered server intake, shared email templates/dispatch, tests and SQL review/undo; role matrix for new objects.
**Tests:** contact/privacy validation; no applicant/CRM calls; CAPTCHA/origin/OFF refusal; spoofing; UTC rate boundaries; concurrent/retry identity conflicts and single email job; admin-only reads; failure/confirmation states; data-preserving undo privileges; synthetic 390/1024/1440 screens. Actual persistence/inbox readback waits for isolated staging and allowlisted inbox.
**SQL:** after code go, prepare replacement complete SQL and undo: remove CRM/applicant/free-message paths, correct idempotency and stop queued sends/revoke exact privileges on undo. Application requires backup → “backup done” → replacement SQL review → separate “SQL go”, plus isolated tests. Old SQL below is evidence only.

## Server report PDF plan — wait for go
**Existing approach works:** use current server `pdf-lib`, fontkit and bundled BAA/appeal fonts. No new vendor/host. It draws PDF, not React/CSS: content/scorecard/tables can match, but line breaks and physical pagination may differ. No alternative provider is proposed.
1. Accept report/run/version identifiers only, never browser figures/branding/appendices. Verify existing session, step-up, tenant, publication/withdrawal/correction and plan gates. Load the exact displayed authorized version; reject stale requests, never silently substitute. Preserve current historical-export prohibition.
2. Reuse shared report model/`buildRcmReport`, with a section inventory to avoid today's print mapper dropping meaningful web sections. Render all static headings, numbers, scorecard and appendices with measured wrapping, repeated table headers, continuation pages, page numbers and Unicode §/dashes. Unsupported glyphs fail clearly. Interactive editing/filter controls are not PDF content.
3. Preserve server Free trimming (never retrieve restricted appendices), paid/PHI access, masking, Tier 1 eligibility, all Appendix A rows and Appendix B's recorded-variance ordering/top 25 and existing note. Do not recalculate money.
4. Generate on demand without retaining PDF files. Log authorized release with report/version IDs before returning bytes; audit failure blocks release. Logging proves release, not that the browser saved it.

**Version-consistency blocker / SQL:** installed appendix RPC has step-up/PHI checks but no explicit Free/publication gate; it reads current findings/claim rows, not published snapshots. Therefore full published-version appendix fidelity is NOT currently guaranteed. Review a version-bound snapshot/export bundle with complete SQL/undo before any database approval; preserve engine math/SQL and existing RLS. Never attach live rows to an older version or invent missing snapshots. Renderer code may proceed independently, but full production PDF acceptance waits on this foundation.

**Sample/tests after approval:** identify an eligible Summit published version through the same authorization flow, not the fictional hearing sample or held run. Read-only inspection found Nov 4 run a23b2346 version 7 ($22,403.40), not proof it is the latest eligible run. Provide labeled synthetic Summit sample only with correct version-bound appendix evidence; otherwise stop that part. Inspect every PDF page and extracted text. Tests cover exact saved figures/headings/scorecard, all blocks, Free exclusion, tenant/step-up/stale/withdrawn refusals, appendix binding/top-25/note, Unicode, overflow/page numbering, MIME/filename and fail-closed logging. No PDF/sample/test execution yet.
**Files:** registered server PDF handler/renderer, existing download controls/shared model, focused tests; reviewed SQL/undo if required. No new service fee; measure existing server usage before acceptance.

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
