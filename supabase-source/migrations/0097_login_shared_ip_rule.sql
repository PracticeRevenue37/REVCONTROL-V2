CREATE INDEX IF NOT EXISTS security_events_ip_failed_idx ON public.security_events (ip_hash, created_at) WHERE kind = 'login_failed';
CREATE OR REPLACE FUNCTION public.security_login_finish(p_email_hash text, p_ip_hash text, p_failed boolean, p_email text DEFAULT NULL::text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s security_login_state; ip security_login_state; w integer; account record; v_admin text; v_n int; v_d int; BEGIN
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
  -- Shared-IP rule: wait only at 20 failures or 5+ distinct emails within 1 hour; 5 min, then 15 min max; never permanent.
  SELECT count(*), count(DISTINCT email_hash) INTO v_n, v_d FROM security_events
   WHERE kind='login_failed' AND ip_hash=p_ip_hash AND created_at > now()-interval '1 hour';
  IF v_n >= 20 OR v_d >= 5 THEN
   INSERT INTO security_login_state(email_hash) VALUES('ip:'||p_ip_hash) ON CONFLICT DO NOTHING;
   UPDATE security_login_state SET
     failures=CASE WHEN window_start<=now()-interval '1 hour' THEN 1 ELSE failures+1 END,
     window_start=CASE WHEN window_start<=now()-interval '1 hour' THEN now() ELSE window_start END,
     pending_until=null, locked_until=null
    WHERE email_hash='ip:'||p_ip_hash RETURNING * INTO ip;
   UPDATE security_login_state SET next_allowed=now()+make_interval(secs=>CASE WHEN ip.failures<=1 THEN 300 ELSE 900 END)
    WHERE email_hash=ip.email_hash;
   INSERT INTO security_events(kind,email_hash,ip_hash) VALUES('ip_login_wait',NULL,p_ip_hash);
   FOR v_admin IN SELECT public.admin_emails() LOOP
    INSERT INTO email_outbox(org_id,to_email,template,data,dedupe_key) VALUES('00000000-0000-0000-0000-000000000001',v_admin,'admin_alert',
      jsonb_build_object('title','Sign-ins paused from one network','message','One network reached the shared wrong-attempt limit and is paused. Review it in Admin security.','path','/admin/security'),
      'ip-login:'||p_ip_hash||':'||ip.window_start::text||':'||ip.failures||':'||v_admin) ON CONFLICT(dedupe_key) DO NOTHING;
   END LOOP;
  END IF;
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
REVOKE ALL ON FUNCTION public.security_login_finish(text, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.security_login_finish(text, text, boolean, text) TO service_role;