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
  status text NOT NULL DEFAULT 'New' CHECK (status IN ('New','Contacted','Done')),
  submission_key text NOT NULL UNIQUE CHECK (length(submission_key) BETWEEN 16 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE public.call_requests FROM PUBLIC, anon, authenticated, sandbox_exec;
GRANT SELECT, UPDATE (status, updated_at) ON public.call_requests TO authenticated;
GRANT ALL ON public.call_requests TO service_role;
ALTER TABLE public.call_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY call_requests_admin_read ON public.call_requests FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY call_requests_admin_status ON public.call_requests FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY security_session_max ON public.call_requests AS RESTRICTIVE FOR ALL TO authenticated USING ((select public.security_session_valid())) WITH CHECK ((select public.security_session_valid()));

-- Server-only atomic intake: flag + 3/email/UTC-day + row + one team outbox + hash-chained audit entry.
CREATE FUNCTION public.call_request_submit(p jsonb, p_org uuid, p_user uuid, p_base text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r call_requests; d jsonb;
BEGIN
  -- The service-only caller must verify the session before supplying p_user.
  IF p_user IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED' USING errcode='P0401'; END IF;
  IF NOT public.feature_enabled('call_requests', p_org) THEN RAISE EXCEPTION 'FEATURE_OFF' USING errcode='P0403'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('call-key:' || (p->>'submission_key')));
  PERFORM pg_advisory_xact_lock(hashtext('call-request:' || lower(p->>'email') || ':' || (now() AT TIME ZONE 'UTC')::date));
  SELECT * INTO r FROM call_requests WHERE submission_key=p->>'submission_key';
  IF FOUND THEN
    IF r.email IS DISTINCT FROM lower(p->>'email') OR r.org_id IS DISTINCT FROM p_org OR r.user_id IS DISTINCT FROM p_user OR r.name IS DISTINCT FROM p->>'name' OR r.practice_name IS DISTINCT FROM p->>'practice' OR r.phone IS DISTINCT FROM p->>'phone' OR r.preferred_day IS DISTINCT FROM (p->>'day')::date OR r.window_start IS DISTINCT FROM (p->>'start')::time OR r.window_end IS DISTINCT FROM (p->>'end')::time OR r.timezone IS DISTINCT FROM p->>'timezone' OR r.topic IS DISTINCT FROM p->>'topic' THEN RAISE EXCEPTION 'INVALID_RETRY'; END IF;
    RETURN r.id;
  END IF;
  IF (SELECT count(*) FROM call_requests WHERE email=lower(p->>'email') AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') >= 3 THEN RAISE EXCEPTION 'RATE_LIMIT' USING errcode='P0429'; END IF;
  INSERT INTO call_requests(org_id,user_id,name,practice_name,email,phone,preferred_day,window_start,window_end,timezone,topic,submission_key)
  VALUES(p_org,p_user,p->>'name',p->>'practice',lower(p->>'email'),p->>'phone',(p->>'day')::date,(p->>'start')::time,(p->>'end')::time,p->>'timezone',p->>'topic',p->>'submission_key')
  RETURNING * INTO r;
  d := jsonb_build_object('request_id',r.id,'name',r.name,'practice',r.practice_name,'email',r.email,'phone',r.phone,'day',r.preferred_day,'start',to_char(r.window_start,'HH24:MI'),'end',to_char(r.window_end,'HH24:MI'),'timezone',r.timezone,'topic',r.topic,'admin_url',CASE WHEN p_org IS NULL THEN p_base||'/admin/support?call='||r.id ELSE p_base||'/admin/orgs/'||p_org END);
  INSERT INTO email_outbox(org_id,to_email,template,data,dedupe_key,status) VALUES
    (p_org,'revlensucontrolbilling@gmail.com','call_request_team',d,'call-team:'||r.id,'pending');
  INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(p_user,p_org,'call_request_created','call_requests',r.id);
  RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.call_request_submit(jsonb,uuid,uuid,text) FROM PUBLIC, anon, authenticated, sandbox_exec;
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
REVOKE ALL ON FUNCTION public.call_request_status_audit() FROM PUBLIC, anon, authenticated, sandbox_exec;

-- Additive server-only lease for booking email dispatch. No changes to existing email table policies.
CREATE TABLE public.call_request_email_leases (
 outbox_id bigint PRIMARY KEY REFERENCES public.email_outbox(id) ON DELETE RESTRICT,
 claimed_at timestamptz NOT NULL
);
REVOKE ALL ON TABLE public.call_request_email_leases FROM PUBLIC, anon, authenticated, sandbox_exec;
GRANT ALL ON public.call_request_email_leases TO service_role;
ALTER TABLE public.call_request_email_leases ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.call_request_email_claim(p_id bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v bigint;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM email_outbox WHERE id=p_id AND template='call_request_team' AND status IN ('pending','failed') AND attempts<3) THEN RETURN false; END IF;
 INSERT INTO call_request_email_leases(outbox_id,claimed_at) VALUES(p_id,now())
 ON CONFLICT(outbox_id) DO UPDATE SET claimed_at=excluded.claimed_at
 WHERE call_request_email_leases.claimed_at < now()-interval '10 minutes'
 RETURNING outbox_id INTO v;
 RETURN v IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION public.call_request_email_claim(bigint) FROM PUBLIC,anon,authenticated,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.call_request_email_claim(bigint) TO service_role;
