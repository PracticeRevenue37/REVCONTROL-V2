CREATE OR REPLACE FUNCTION public.qa_promotion_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE r prompt_regressions;BEGIN IF TG_OP='UPDATE' AND(NEW.body IS DISTINCT FROM OLD.body OR NEW.model IS DISTINCT FROM OLD.model OR NEW.task IS DISTINCT FROM OLD.task) THEN RAISE EXCEPTION 'Create a new prompt version instead of editing';END IF;IF NEW.task='chart_review' AND NEW.is_active AND(TG_OP='INSERT' OR NOT OLD.is_active) THEN SELECT * INTO r FROM prompt_regressions WHERE prompt_version_id=NEW.id ORDER BY created_at DESC,id DESC LIMIT 1;IF r.id IS NULL OR r.prompt_fingerprint IS DISTINCT FROM qa_prompt_fingerprint(NEW.body,NEW.model) OR r.fixture_hash IS DISTINCT FROM '2b50c1500aeecc7369f9b6a4bfcb4bee9357ceccdff6efa7f87d687d8845f825' OR r.scorer_version IS DISTINCT FROM 'exact-procedure-v2' OR r.status<>'complete' OR NOT qa_regression_pass(r.em_correct,r.em_total,r.procedure_correct,r.procedure_total,r.failed_cases) THEN RAISE EXCEPTION 'Regression required: E/M 90%% and procedures 95%%, complete current fixture';END IF;END IF;RETURN NEW;END $function$
;
