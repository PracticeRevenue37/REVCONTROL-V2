-- Progressive sign-in wait per email AND per IP (mirrored in src/lib/security-policy.ts loginWait).
-- 3 failures -> 60 s, 5 -> 120 s, 6 -> 180 s, 7-9 -> 900 s + owner email, 10 in 24 h -> email locked until admin unlock
-- (IP keys cap at 900 s, never permanent). Success resets the email counter.
CREATE OR REPLACE FUNCTION public.security_login_wait(p_failures integer)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN p_failures >= 10 THEN -1 WHEN p_failures >= 7 THEN 900 WHEN p_failures = 6 THEN 180
              WHEN p_failures = 5 THEN 120 WHEN p_failures = 3 THEN 60 ELSE 0 END $$;

CREATE OR REPLACE FUNCTION public.security_login_check(p_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s security_login_state; w integer; BEGIN
 INSERT INTO security_login_state(email_hash) VALUES(p_key) ON CONFLICT DO NOTHING;
 SELECT * INTO s FROM security_login_state WHERE email_hash=p_key FOR UPDATE;
 IF s.locked_until > now() THEN RETURN jsonb_build_object('allowed',false,'locked',true,'captcha',true); END IF;
 IF s.window_start <= now()-interval '24 hours' THEN
  UPDATE security_login_state SET failures=0,window_start=now(),locked_until=null,next_allowed=null,pending_until=null WHERE email_hash=p_key RETURNING * INTO s;
 END IF;
 w := greatest(0, ceil(extract(epoch FROM greatest(s.next_allowed, s.pending_until) - now())))::int;
 IF w > 0 THEN RETURN jsonb_build_object('allowed',false,'retry_after',w,'captcha',s.failures>=3); END IF;
 RETURN jsonb_build_object('allowed',true,'captcha',s.failures>=3,'failures',s.failures);
END $$;

CREATE OR REPLACE FUNCTION public.security_login_begin(p_email_hash text, p_ip_hash text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e jsonb; i jsonb; BEGIN
 e := public.security_login_check(p_email_hash);
 IF p_ip_hash IS NOT NULL THEN i := public.security_login_check('ip:'||p_ip_hash); END IF;
 IF NOT (e->>'allowed')::boolean THEN RETURN e; END IF;
 IF i IS NOT NULL AND NOT (i->>'allowed')::boolean THEN RETURN i - 'locked'; END IF;
 UPDATE security_login_state SET pending_until=now()+interval '15 seconds' WHERE email_hash=p_email_hash;
 RETURN e;
END $$;

CREATE OR REPLACE FUNCTION public.security_login_finish(p_email_hash text, p_ip_hash text, p_failed boolean, p_email text DEFAULT NULL::text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s security_login_state; ip security_login_state; w integer; account record; v_admin text; BEGIN
 IF NOT p_failed THEN
  UPDATE security_login_state SET pending_until=null,failures=0,window_start=now(),locked_until=null,next_allowed=null WHERE email_hash=p_email_hash;
  RETURN jsonb_build_object('captcha',false,'locked',false,'retry_after',0);
 END IF;
 INSERT INTO security_events(kind,email_hash,ip_hash) VALUES('login_failed',p_email_hash,p_ip_hash);
 INSERT INTO security_login_state(email_hash) VALUES(p_email_hash) ON CONFLICT DO NOTHING;
 UPDATE security_login_state SET failures=failures+1,pending_until=null WHERE email_hash=p_email_hash RETURNING * INTO s;
 w := public.security_login_wait(s.failures);
 UPDATE security_login_state SET next_allowed=CASE WHEN w>0 THEN now()+make_interval(secs=>w) END,
        locked_until=CASE WHEN w<0 THEN 'infinity'::timestamptz END WHERE email_hash=p_email_hash RETURNING * INTO s;
 IF p_ip_hash IS NOT NULL THEN
  INSERT INTO security_login_state(email_hash) VALUES('ip:'||p_ip_hash) ON CONFLICT DO NOTHING;
  UPDATE security_login_state SET failures=CASE WHEN window_start<=now()-interval '24 hours' THEN 1 ELSE failures+1 END,
         window_start=CASE WHEN window_start<=now()-interval '24 hours' THEN now() ELSE window_start END, pending_until=null
   WHERE email_hash='ip:'||p_ip_hash RETURNING * INTO ip;
  UPDATE security_login_state SET next_allowed=now()+make_interval(secs=>CASE WHEN security_login_wait(ip.failures)<0 THEN 900 ELSE security_login_wait(ip.failures) END)
   WHERE email_hash=ip.email_hash AND security_login_wait(ip.failures)<>0;
 END IF;
 SELECT u.id,u.email,p.org_id,p.role INTO account FROM auth.users u JOIN profiles p ON p.id=u.id WHERE lower(u.email)=lower(p_email) LIMIT 1;
 IF FOUND THEN
  IF s.failures >= 7 THEN
   INSERT INTO email_outbox(org_id,to_email,template,data,dedupe_key) VALUES(account.org_id,account.email,'security_lockout','{"path":"/reset"}'::jsonb,
     'lockout:'||p_email_hash||':'||s.window_start::text||':'||s.failures) ON CONFLICT(dedupe_key) DO NOTHING;
  END IF;
  IF s.failures = 5 AND account.role::text IN ('admin','coder','sales') THEN
   FOR v_admin IN SELECT public.admin_emails() LOOP
    INSERT INTO email_outbox(org_id,to_email,template,data,dedupe_key) VALUES('00000000-0000-0000-0000-000000000001',v_admin,'admin_alert',
      jsonb_build_object('title','Repeated failed sign-ins on a staff account','message','A staff account had 5 wrong sign-in attempts. Review it in Admin security.','path','/admin/security'),
      'staff-login:'||p_email_hash||':'||s.window_start::text||':'||v_admin) ON CONFLICT(dedupe_key) DO NOTHING;
   END LOOP;
  END IF;
 END IF;
 IF w < 0 THEN INSERT INTO security_events(kind,email_hash,ip_hash) VALUES('account_locked',p_email_hash,p_ip_hash); END IF;
 RETURN jsonb_build_object('captcha',s.failures>=3,'locked',w<0,'retry_after',greatest(w,0));
END $$;

REVOKE ALL ON FUNCTION public.security_login_check(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.security_login_begin(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.security_login_check(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.security_login_begin(text, text) TO service_role;
DROP FUNCTION IF EXISTS public.security_login_begin(text);