-- Rolled-back check of the server sign-in schedule (synthetic hashes only; nothing is kept).
-- Expect waits [0,0,60,0,120,180,900,900,900,-1 locked], begin blocked while waiting,
-- success resets the email counter, and a shared IP is slowed after 3 failures across different emails.
DO $$
DECLARE r jsonb; out jsonb := '[]'; b jsonb; i int; ip text := 'test-ip-' || gen_random_uuid(); em text := 'test-email-' || gen_random_uuid();
BEGIN
  FOR i IN 1..10 LOOP
    r := public.security_login_finish(em, NULL, true, NULL);
    out := out || jsonb_build_array(CASE WHEN (r->>'locked')::boolean THEN -1 ELSE (r->>'retry_after')::int END);
  END LOOP;
  b := public.security_login_begin(em, NULL);
  IF out <> '[0,0,60,0,120,180,900,900,900,-1]'::jsonb THEN RAISE EXCEPTION 'SCHEDULE_FAIL %', out; END IF;
  IF (b->>'allowed')::boolean OR NOT (b->>'locked')::boolean THEN RAISE EXCEPTION 'LOCK_FAIL %', b; END IF;
  -- success resets
  PERFORM public.security_login_finish(em, NULL, false, NULL);
  IF (SELECT failures FROM security_login_state WHERE email_hash = em) <> 0 THEN RAISE EXCEPTION 'RESET_FAIL'; END IF;
  -- wait blocks begin
  PERFORM public.security_login_finish(em, NULL, true, NULL); PERFORM public.security_login_finish(em, NULL, true, NULL); PERFORM public.security_login_finish(em, NULL, true, NULL);
  b := public.security_login_begin(em, NULL);
  IF (b->>'allowed')::boolean OR (b->>'retry_after')::int NOT BETWEEN 59 AND 60 THEN RAISE EXCEPTION 'WAIT_FAIL %', b; END IF;
  -- IP limit across three different emails
  FOR i IN 1..3 LOOP PERFORM public.security_login_finish('test-other-' || i || gen_random_uuid(), ip, true, NULL); END LOOP;
  b := public.security_login_begin('test-fresh-' || gen_random_uuid(), ip);
  IF (b->>'allowed')::boolean THEN RAISE EXCEPTION 'IP_FAIL %', b; END IF;
  RAISE EXCEPTION 'LOGIN_WAIT_OK schedule=% ip_wait=%', out, b->>'retry_after';
END $$;
