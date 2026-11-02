-- Rolled-back check of the server sign-in schedule (synthetic hashes only; nothing is kept).
-- Expect waits [0,0,60,0,120,180,900,900,900,-1 locked], begin blocked while waiting,
-- success resets the email counter, and a shared IP waits only at 20 failures or 5+ emails per hour.
DO $$
DECLARE r jsonb; out jsonb := '[]'; b jsonb; i int; em2 text; ip text := 'test-ip-' || gen_random_uuid(); em text := 'test-email-' || gen_random_uuid();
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
  -- shared IP: 3 people each make 2 mistakes -> nobody blocked
  FOR i IN 1..3 LOOP
    em2 := 'test-clinic-' || i || gen_random_uuid();
    PERFORM public.security_login_finish(em2, ip, true, NULL); PERFORM public.security_login_finish(em2, ip, true, NULL);
    b := public.security_login_begin(em2, ip);
    IF NOT (b->>'allowed')::boolean THEN RAISE EXCEPTION 'CLINIC_BLOCKED %', b; END IF;
    PERFORM public.security_login_finish(em2, ip, false, NULL);
  END LOOP;
  -- 20 mistakes from one IP spread over 4 emails (below the 5-email trigger) -> IP wait of 5 minutes
  ip := 'test-ip20-' || gen_random_uuid();
  FOR i IN 1..20 LOOP PERFORM public.security_login_finish('test-ip20-' || (i % 4), ip, true, NULL); END LOOP;
  b := public.security_login_begin('test-fresh-' || gen_random_uuid(), ip);
  IF (b->>'allowed')::boolean OR (b->>'retry_after')::int NOT BETWEEN 299 AND 300 THEN RAISE EXCEPTION 'IP20_FAIL %', b; END IF;
  -- 4 different emails, 1 mistake each -> no wait; the 5th different email -> IP wait of 5 minutes
  ip := 'test-ip5-' || gen_random_uuid();
  FOR i IN 1..4 LOOP PERFORM public.security_login_finish('test-five-' || i || ip, ip, true, NULL); END LOOP;
  b := public.security_login_begin('test-fresh-' || gen_random_uuid(), ip);
  IF NOT (b->>'allowed')::boolean THEN RAISE EXCEPTION 'FOUR_EMAILS_BLOCKED %', b; END IF;
  PERFORM public.security_login_finish('test-five-5' || ip, ip, true, NULL);
  b := public.security_login_begin('test-fresh-' || gen_random_uuid(), ip);
  IF (b->>'allowed')::boolean OR (b->>'retry_after')::int NOT BETWEEN 299 AND 300 THEN RAISE EXCEPTION 'FIVE_EMAILS_FAIL %', b; END IF;
  RAISE EXCEPTION 'LOGIN_WAIT_OK schedule=% ip_wait=%', out, b->>'retry_after';
END $$;
