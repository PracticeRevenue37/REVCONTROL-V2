CREATE TABLE public.security_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, kind text NOT NULL, email_hash text, ip_hash text, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.security_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.security_events_id_seq TO service_role;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX security_events_failed_idx ON public.security_events(email_hash,created_at) WHERE kind='login_failed';
CREATE TABLE public.security_rate_buckets (bucket text PRIMARY KEY, hits integer NOT NULL DEFAULT 0, reset_at timestamptz NOT NULL);
GRANT ALL ON public.security_rate_buckets TO service_role;
ALTER TABLE public.security_rate_buckets ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.security_login_state (email_hash text PRIMARY KEY, failures integer NOT NULL DEFAULT 0, window_start timestamptz NOT NULL DEFAULT now(), locked_until timestamptz, next_allowed timestamptz, pending_until timestamptz);
GRANT ALL ON public.security_login_state TO service_role;
ALTER TABLE public.security_login_state ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.security_session_proofs (session_id uuid PRIMARY KEY, user_id uuid NOT NULL, verified_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.security_session_proofs TO service_role;
ALTER TABLE public.security_session_proofs ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.security_revoked_sessions (session_id uuid PRIMARY KEY, user_id uuid NOT NULL, revoked_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.security_revoked_sessions TO service_role;
ALTER TABLE public.security_revoked_sessions ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.security_take_rate(p_bucket text,p_limit integer,p_window integer) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer; BEGIN
 INSERT INTO security_rate_buckets(bucket,hits,reset_at) VALUES(p_bucket,1,now()+make_interval(secs=>p_window))
 ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN security_rate_buckets.reset_at<=now() THEN 1 ELSE security_rate_buckets.hits+1 END,reset_at=CASE WHEN security_rate_buckets.reset_at<=now() THEN now()+make_interval(secs=>p_window) ELSE security_rate_buckets.reset_at END RETURNING hits INTO n;
 RETURN n<=p_limit;
END $$;
REVOKE ALL ON FUNCTION public.security_take_rate(text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.security_take_rate(text,integer,integer) TO service_role;
CREATE OR REPLACE FUNCTION public.security_login_begin(p_email_hash text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s security_login_state; wait_seconds integer; BEGIN
 INSERT INTO security_login_state(email_hash) VALUES(p_email_hash) ON CONFLICT DO NOTHING;
 SELECT * INTO s FROM security_login_state WHERE email_hash=p_email_hash FOR UPDATE;
 IF s.locked_until>now() THEN RETURN jsonb_build_object('allowed',false,'retry_after',ceil(extract(epoch FROM s.locked_until-now())),'captcha',s.failures>=5); END IF;
 IF s.window_start<=now()-interval '15 minutes' THEN UPDATE security_login_state SET failures=0,window_start=now(),locked_until=null,next_allowed=null,pending_until=null WHERE email_hash=p_email_hash RETURNING * INTO s; END IF;
 wait_seconds:=greatest(0,ceil(extract(epoch FROM greatest(s.next_allowed,s.pending_until)-now())));
 IF wait_seconds>0 THEN RETURN jsonb_build_object('allowed',false,'retry_after',wait_seconds,'captcha',s.failures>=5); END IF;
 UPDATE security_login_state SET pending_until=now()+interval '15 seconds' WHERE email_hash=p_email_hash;
 RETURN jsonb_build_object('allowed',true,'captcha',s.failures>=5,'failures',s.failures);
END $$;
REVOKE ALL ON FUNCTION public.security_login_begin(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.security_login_begin(text) TO service_role;
CREATE OR REPLACE FUNCTION public.security_login_finish(p_email_hash text,p_ip_hash text,p_failed boolean,p_email text DEFAULT null) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s security_login_state; account record; BEGIN
 SELECT * INTO s FROM security_login_state WHERE email_hash=p_email_hash FOR UPDATE;
 IF p_failed THEN
 INSERT INTO security_events(kind,email_hash,ip_hash) VALUES('login_failed',p_email_hash,p_ip_hash);
 UPDATE security_login_state SET failures=failures+1,pending_until=null,next_allowed=now()+make_interval(secs=>CASE WHEN failures+1>=5 THEN least(60,power(2,failures+1-4)::integer) ELSE 0 END),locked_until=CASE WHEN failures+1>=10 THEN now()+interval '30 minutes' ELSE null END WHERE email_hash=p_email_hash RETURNING * INTO s;
 IF s.failures=10 THEN
 SELECT p.org_id,u.email INTO account FROM auth.users u JOIN profiles p ON p.id=u.id WHERE lower(u.email)=lower(p_email) LIMIT 1;
 IF FOUND THEN INSERT INTO email_outbox(org_id,to_email,template,data,dedupe_key) VALUES(account.org_id,account.email,'security_lockout','{"path":"/reset"}'::jsonb,'lockout:'||p_email_hash||':'||s.window_start::text) ON CONFLICT(dedupe_key) DO NOTHING; END IF;
 END IF;
 ELSE UPDATE security_login_state SET pending_until=null WHERE email_hash=p_email_hash; END IF;
 RETURN jsonb_build_object('captcha',s.failures>=5,'locked',s.failures>=10);
END $$;
REVOKE ALL ON FUNCTION public.security_login_finish(text,text,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.security_login_finish(text,text,boolean,text) TO service_role;
CREATE OR REPLACE FUNCTION public.security_session_valid() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=nullif(auth.jwt()->>'session_id','')::uuid AND s.user_id=auth.uid() AND s.created_at>now()-interval '12 hours' AND (s.not_after IS NULL OR s.not_after>now()) AND NOT EXISTS(SELECT 1 FROM security_revoked_sessions r WHERE r.session_id=s.id));
$$;
REVOKE ALL ON FUNCTION public.security_session_valid() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.security_session_valid() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.internal_aal_ok() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.security_session_valid() AND coalesce(auth.jwt()->>'aal','aal1')='aal2'; $$;
CREATE OR REPLACE FUNCTION public.security_require_step_up() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.security_session_valid() OR NOT EXISTS(SELECT 1 FROM security_session_proofs WHERE session_id=nullif(auth.jwt()->>'session_id','')::uuid AND user_id=auth.uid() AND verified_at>now()-interval '5 minutes') THEN RAISE EXCEPTION 'Please verify your identity again.' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.security_require_step_up() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.security_require_step_up() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.security_active_sessions() RETURNS TABLE(session_id uuid,started_at timestamptz,last_seen timestamptz,current_session boolean,device text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.security_session_valid() THEN RAISE EXCEPTION 'Please sign in again.' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT s.id,s.created_at,coalesce(s.refreshed_at::timestamptz,s.updated_at),s.id=nullif(auth.jwt()->>'session_id','')::uuid,CASE WHEN s.user_agent ILIKE '%android%' THEN 'Android device' WHEN s.user_agent ILIKE '%iphone%' OR s.user_agent ILIKE '%ipad%' THEN 'iOS device' WHEN s.user_agent ILIKE '%windows%' THEN 'Windows device' WHEN s.user_agent ILIKE '%macintosh%' THEN 'Mac device' ELSE 'Browser session' END FROM auth.sessions s WHERE s.user_id=auth.uid() AND s.created_at>now()-interval '12 hours' AND NOT EXISTS(SELECT 1 FROM security_revoked_sessions r WHERE r.session_id=s.id) ORDER BY s.created_at DESC;
END $$;
REVOKE ALL ON FUNCTION public.security_active_sessions() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.security_active_sessions() TO authenticated;
CREATE OR REPLACE FUNCTION public.security_revoke_other_sessions() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 PERFORM public.security_require_step_up();
 INSERT INTO security_revoked_sessions(session_id,user_id) SELECT id,user_id FROM auth.sessions WHERE user_id=auth.uid() AND id<>nullif(auth.jwt()->>'session_id','')::uuid ON CONFLICT DO NOTHING;
 INSERT INTO audit_log(actor_id,action,entity) VALUES(auth.uid(),'revoke_other_sessions','security_sessions');
END $$;
REVOKE ALL ON FUNCTION public.security_revoke_other_sessions() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.security_revoke_other_sessions() TO authenticated;
CREATE OR REPLACE FUNCTION public.security_sensitive_write() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF auth.uid() IS NOT NULL THEN
  IF TG_TABLE_NAME='engine_settings' OR (TG_TABLE_NAME='profiles' AND NEW.role IS DISTINCT FROM OLD.role) THEN PERFORM public.security_require_step_up(); END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER security_engine_step_up BEFORE UPDATE ON public.engine_settings FOR EACH ROW EXECUTE FUNCTION public.security_sensitive_write();
CREATE TRIGGER security_role_step_up BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.security_sensitive_write();
CREATE OR REPLACE FUNCTION public.security_write_rate() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF auth.uid() IS NOT NULL THEN
 IF NOT public.security_session_valid() THEN RAISE EXCEPTION 'Please sign in again.' USING ERRCODE='42501'; END IF;
 IF NOT public.security_take_rate(TG_TABLE_NAME||':'||auth.uid()::text,CASE WHEN TG_TABLE_NAME='support_messages' THEN 20 ELSE 30 END,3600) THEN RAISE EXCEPTION 'Please try again later.' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER security_support_rate BEFORE INSERT ON public.support_messages FOR EACH ROW EXECUTE FUNCTION public.security_write_rate();
CREATE TRIGGER security_file_rate BEFORE INSERT ON public.files FOR EACH ROW EXECUTE FUNCTION public.security_write_rate();
DO $$ DECLARE f record; definition text; t record; BEGIN
 FOR f IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('delete_file','admin_set_user_role','admin_set_setting','report_appeal_list') LOOP
  definition:=pg_get_functiondef(f.oid);
  IF definition ILIKE '%LANGUAGE plpgsql%' THEN definition:=regexp_replace(definition,'\mbegin\M','begin PERFORM public.security_require_step_up();','i'); EXECUTE definition; END IF;
 END LOOP;
 FOR t IN SELECT DISTINCT table_name FROM information_schema.role_table_grants WHERE table_schema='public' AND grantee='authenticated' AND table_name NOT IN ('profiles','engine_settings') LOOP
  IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=t.table_name AND c.relkind='r' AND c.relrowsecurity) THEN
   EXECUTE format('CREATE POLICY security_session_max ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.security_session_valid()) WITH CHECK (public.security_session_valid())',t.table_name);
  END IF;
 END LOOP;
END $$;