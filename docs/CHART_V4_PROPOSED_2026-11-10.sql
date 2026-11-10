-- REVIEW ONLY / UNAPPLIED. Requires verified backup and separate SQL go.
-- Real user's admin + fresh step-up required; tool credentials cannot impersonate them.
DO $$ DECLARE source public.prompt_versions; candidate uuid;
BEGIN
 PERFORM public.security_require_step_up(); PERFORM public.require_admin();
 SELECT * INTO source FROM public.prompt_versions WHERE task='chart_review' AND version=1;
 IF source.id IS NULL OR md5(source.body)<>'c348e27814ea6f9c616e9f44cf29d25f'
 THEN RAISE EXCEPTION 'Prompt snapshot drift'; END IF;
 IF EXISTS(SELECT 1 FROM public.prompt_versions WHERE task='chart_review' AND version=4)
 THEN RAISE EXCEPTION 'Candidate version already exists'; END IF;
 INSERT INTO public.prompt_versions(task,version,body,model,is_active,created_by)
 VALUES('chart_review',4,source.body,'claude-sonnet-5-5',false,auth.uid()) RETURNING id INTO candidate;
 INSERT INTO public.audit_log(actor_id,action,entity,entity_id)
 VALUES(auth.uid(),'create_prompt_version','prompt_versions',candidate);
END $$;
-- Rollback: delete ONLY the exact new inactive candidate after proving no ai_reviews
-- or prompt_regressions references. Otherwise keep inactive for immutable history.
-- Active v1/v2/v3 and all report payloads remain untouched.