-- Explicitly authorized Summit TEST-only probe; every temporary record rolls back.
DO $$ DECLARE v_org uuid:='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'; v_run uuid; d jsonb; a jsonb; bc numeric; mc numeric; BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=v_org AND is_test) THEN RAISE EXCEPTION 'NOT_TEST'; END IF;
 BEGIN
 INSERT INTO public.audit_runs(org_id,tier,status,period_start,period_end) VALUES(v_org,1,'draft','2025-10-01','2026-09-15') RETURNING id INTO v_run;
 d:=public.engine_denials(v_run); a:=public.engine_ar(v_run);
 SELECT (x->>'denial_rate_lines_pct')::numeric INTO bc FROM jsonb_array_elements(d->'by_payer') x WHERE x->>'payer'='Blue Cross';
 IF bc IS DISTINCT FROM 13.73 THEN RAISE EXCEPTION 'BLUE_CROSS_BASELINE_FAILED'; END IF;
 SELECT (x->>'denial_rate_lines_pct')::numeric INTO mc FROM jsonb_array_elements(d->'by_payer') x WHERE x->>'payer'='Medicare';
 IF mc IS DISTINCT FROM 7.63 THEN RAISE EXCEPTION 'MEDICARE_BASELINE_FAILED'; END IF;
 IF (a->>'days_in_ar')::numeric IS DISTINCT FROM 45.7 THEN RAISE EXCEPTION 'AR_BASELINE_FAILED'; END IF;
 RAISE EXCEPTION 'ROLLBACK_BASELINE_PASS';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'ROLLBACK_BASELINE_PASS' THEN RAISE; END IF; END;
END $$;