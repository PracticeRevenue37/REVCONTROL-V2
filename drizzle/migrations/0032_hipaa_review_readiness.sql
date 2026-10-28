-- 0032 HIPAA review readiness (PRD 13.2, M5). No audit calculation or engine SQL changes.

-- 1. Staff two-step sign-in is always required; the optional switch is retired.
CREATE OR REPLACE FUNCTION public.staff_mfa_required() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT true; $$;
UPDATE public.engine_settings SET value = 'true'::jsonb WHERE key = 'security.require_mfa_internal';
CREATE OR REPLACE FUNCTION public.guard_staff_mfa_setting() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.key = 'security.require_mfa_internal' AND coalesce(NEW.value #>> '{}', 'true') <> 'true' THEN
    RAISE EXCEPTION 'Two-step sign-in is always required for staff' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_staff_mfa_setting ON public.engine_settings;
CREATE TRIGGER guard_staff_mfa_setting BEFORE INSERT OR UPDATE ON public.engine_settings FOR EACH ROW EXECUTE FUNCTION public.guard_staff_mfa_setting();
COMMENT ON FUNCTION public.staff_mfa_required() IS 'Always true since 0032; setting security.require_mfa_internal is DEPRECATED.';

-- 2. Lock for 15 minutes after 5 failed sign-ins within 15 minutes; email the user once per lock.
CREATE OR REPLACE FUNCTION public.security_login_finish(p_email_hash text,p_ip_hash text,p_failed boolean,p_email text DEFAULT null) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s security_login_state; account record; BEGIN
 SELECT * INTO s FROM security_login_state WHERE email_hash=p_email_hash FOR UPDATE;
 IF p_failed THEN
  INSERT INTO security_events(kind,email_hash,ip_hash) VALUES('login_failed',p_email_hash,p_ip_hash);
  UPDATE security_login_state SET failures=failures+1,pending_until=null,next_allowed=null,
    locked_until=CASE WHEN failures+1>=5 THEN now()+interval '15 minutes' ELSE null END
   WHERE email_hash=p_email_hash RETURNING * INTO s;
  IF s.failures=5 THEN
   INSERT INTO security_events(kind,email_hash,ip_hash) VALUES('account_locked',p_email_hash,p_ip_hash);
   SELECT p.org_id,u.email INTO account FROM auth.users u JOIN profiles p ON p.id=u.id WHERE lower(u.email)=lower(p_email) LIMIT 1;
   IF FOUND THEN INSERT INTO email_outbox(org_id,to_email,template,data,dedupe_key) VALUES(account.org_id,account.email,'security_lockout','{"path":"/reset"}'::jsonb,'lockout:'||p_email_hash||':'||s.window_start::text) ON CONFLICT(dedupe_key) DO NOTHING; END IF;
  END IF;
 ELSE UPDATE security_login_state SET pending_until=null,failures=0,window_start=now(),locked_until=null WHERE email_hash=p_email_hash; END IF;
 RETURN jsonb_build_object('captcha',s.failures>=3,'locked',s.failures>=5);
END $$;
REVOKE ALL ON FUNCTION public.security_login_finish(text,text,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.security_login_finish(text,text,boolean,text) TO service_role;

-- 3. Sign out of all devices (including this one).
CREATE OR REPLACE FUNCTION public.security_revoke_all_sessions() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 PERFORM public.security_require_step_up();
 INSERT INTO audit_log(actor_id,action,entity) VALUES(auth.uid(),'revoke_all_sessions','security_sessions');
 INSERT INTO security_revoked_sessions(session_id,user_id) SELECT id,user_id FROM auth.sessions WHERE user_id=auth.uid() ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.security_revoke_all_sessions() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.security_revoke_all_sessions() TO authenticated;

-- 4. Encryption key id stored with every encrypted PHI value (one id per row covers all *_enc columns on it).
ALTER TABLE public.claims ADD COLUMN IF NOT EXISTS phi_key_id text NOT NULL DEFAULT 'k1';
ALTER TABLE public.chart_notes ADD COLUMN IF NOT EXISTS phi_key_id text NOT NULL DEFAULT 'k1';
ALTER TABLE public.staff_roster ADD COLUMN IF NOT EXISTS phi_key_id text NOT NULL DEFAULT 'k1';
CREATE INDEX IF NOT EXISTS claims_phi_key_idx ON public.claims(phi_key_id);
CREATE INDEX IF NOT EXISTS chart_notes_phi_key_idx ON public.chart_notes(phi_key_id);
CREATE INDEX IF NOT EXISTS staff_roster_phi_key_idx ON public.staff_roster(phi_key_id);

-- 5. Audit log append-only for every role, service role included (trigger + no privilege).
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_log FROM PUBLIC, anon, authenticated, service_role;
DROP POLICY IF EXISTS audit_log_no_delete ON public.audit_log;
CREATE POLICY audit_log_no_delete ON public.audit_log AS RESTRICTIVE FOR DELETE TO authenticated USING (false);
DROP POLICY IF EXISTS audit_log_no_update ON public.audit_log;
CREATE POLICY audit_log_no_update ON public.audit_log AS RESTRICTIVE FOR UPDATE TO authenticated USING (false);