-- PROPOSAL ONLY. NOT APPLIED. Summit TEST only; no deletes or amount/event updates.
BEGIN;
LOCK TABLE public.recovery_ledger IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.recovery_events IN SHARE MODE;
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.organizations WHERE id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd' AND is_test)
 OR NOT EXISTS(SELECT 1 FROM public.engine_settings WHERE key='uploads.accept_real' AND value='false'::jsonb)
 THEN RAISE EXCEPTION 'TEST_OR_UPLOAD_GUARD_FAILED'; END IF;
 IF (SELECT md5(jsonb_agg(to_jsonb(l) ORDER BY id)::text) FROM public.recovery_ledger l WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd') <> '10023e1c17c7a6149887096572b43dd8'
 OR (SELECT md5(jsonb_agg(to_jsonb(e) ORDER BY id)::text) FROM public.recovery_events e WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd') <> '28c5f9688de8366016b271f86260adf4'
 THEN RAISE EXCEPTION 'LEDGER_OR_EVENTS_CHANGED_REFRESH_PROPOSAL'; END IF;
END $guard$;

ALTER TABLE public.recovery_ledger DROP CONSTRAINT recovery_ledger_status_check;
ALTER TABLE public.recovery_ledger ADD CONSTRAINT recovery_ledger_status_check
 CHECK(status IN ('identified','in_progress','won_awaiting_payment','recovered','written_off','not_pursued','superseded'));
-- Preserve existing stats logic/ACL; exclude only superseded records from its active scope.
DO $stats$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public._recovery_stats(uuid[])'::regprocedure);
 IF md5(d)<>'3bb376d2c32c45fc6aecea7440a76b8d' THEN RAISE EXCEPTION 'STATS_BASELINE_CHANGED'; END IF;
 d:=replace(d,'where org_id = any(p_orgs)','where org_id = any(p_orgs) and status <> ''superseded''');
 EXECUTE d;
END $stats$;
DO $mark$
DECLARE n integer;
BEGIN
 UPDATE public.recovery_ledger SET status='superseded'
 WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'
 AND id=ANY(ARRAY[
  '0688abcd-1329-400d-86d8-a184c4abe70d'::uuid,
  '224d9cae-e8dc-4b0f-856a-d5cc581e0ea9'::uuid,
  '26e5904b-a5c4-4fb9-9e3d-019771761ea3'::uuid,
  '34d5e9b3-4567-48bc-9d88-1b0126f32c56'::uuid,
  '3fca22a3-d1f5-401d-80df-7277f000f87e'::uuid,
  '4f7bf12f-d32e-477a-b7e0-44282c3239b2'::uuid,
  '51be89fe-b36a-4d6f-a8cb-799e454258c9'::uuid,
  '58a10512-012f-46e8-84a9-6a6a9bc16258'::uuid,
  '625f8731-6a79-462f-8470-00eeed992bb9'::uuid,
  '819a44a0-3326-492e-8c0f-92081143571e'::uuid,
  '8a6f527b-95cd-46c0-9bcc-40ba1805c9d1'::uuid,
  '9103d2e2-7883-49be-a997-2ddfab080c7f'::uuid,
  '9f2b8449-f630-4d1a-9af5-4ed37e809b43'::uuid,
  'b05f0e61-b5e1-4d1b-84e4-b60e6603428d'::uuid,
  'da810188-43a6-4842-835c-60caa275d922'::uuid
]) AND status='identified' AND claim_line_id IS NULL
 AND NOT EXISTS(SELECT 1 FROM public.recovery_events e WHERE e.ledger_id=recovery_ledger.id);
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>15 THEN RAISE EXCEPTION 'EXACT_FIFTEEN_UNWORKED_ROWS_REQUIRED'; END IF;
 IF (SELECT md5(jsonb_agg(to_jsonb(l) ORDER BY id)::text) FROM public.recovery_ledger l WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd')<>'466da7473709f82678bc326cdbae4557'
 THEN RAISE EXCEPTION 'UNEXPECTED_LEDGER_CHANGE'; END IF;
 INSERT INTO public.audit_log(actor_id,org_id,action,entity)
 VALUES(auth.uid(),'5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd','ledger_supersede_15_reviewed_assessments','recovery_ledger');
END $mark$;
COMMIT;
