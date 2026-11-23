-- PROPOSAL ONLY. Run after approved application, as the database owner.
-- Read-only against Summit TEST; no jobs, deliveries, records or settings changed.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '15s';
DO $check$
DECLARE n_metrics bigint; n_alerts bigint;
BEGIN
 IF md5(pg_get_functiondef('public.monitoring_review_reason(uuid)'::regprocedure)) <> 'aea14acb218812973cb984219245884f' THEN
  RAISE EXCEPTION 'Unexpected function definition';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd' AND is_test) THEN
  RAISE EXCEPTION 'Designated synthetic practice required';
 END IF;
 SELECT count(*) INTO n_metrics FROM public.monthly_metrics WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
 SELECT count(*) INTO n_alerts FROM public.monitoring_alerts WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
 PERFORM public.monitoring_review_reason('4a75fcf0-a838-4d5a-a746-1b30799d805d');
 PERFORM public.run_hold_reason('4a75fcf0-a838-4d5a-a746-1b30799d805d');
 IF n_metrics <> (SELECT count(*) FROM public.monthly_metrics WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd')
 OR n_alerts <> (SELECT count(*) FROM public.monitoring_alerts WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd') THEN
  RAISE EXCEPTION 'Read changed monitoring rows';
 END IF;
END $check$;
ROLLBACK;
-- Then verify the real owner GET /rest/v1/reports and both screens.
-- Do not treat an owner-less read or empty synthetic fixture as authorization acceptance.