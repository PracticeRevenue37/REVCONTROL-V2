-- Disposable CI only. Literal synthetic assertions; no application rows.
DO $$ BEGIN
 IF public.qa_regression_pass(89,100,95,100,0) THEN RAISE EXCEPTION 'E/M below 90 promoted';END IF;
 IF public.qa_regression_pass(90,100,94,100,0) THEN RAISE EXCEPTION 'procedure below 95 promoted';END IF;
 IF NOT public.qa_regression_pass(90,100,95,100,0) THEN RAISE EXCEPTION 'threshold rejected';END IF;
 IF public.qa_regression_pass(90,100,95,100,1) OR public.qa_regression_pass(0,0,95,100,0) THEN RAISE EXCEPTION 'incomplete evaluation promoted';END IF;
 IF public.qa_due_at('2026-10-29 11:50+00')<>'2026-11-03 11:50+00'::timestamptz THEN RAISE EXCEPTION '3-business-day due date';END IF;
 IF has_table_privilege('authenticated','public.prompt_regressions','INSERT') OR has_table_privilege('anon','public.prompt_regressions','SELECT') THEN RAISE EXCEPTION 'untrusted regression access';END IF;
 BEGIN
  INSERT INTO public.prompt_versions(task,version,body,model,is_active) VALUES('chart_review',2147480000,'Synthetic below-target prompt','synthetic-no-model',true);
  RAISE EXCEPTION 'promotion bypassed';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE 'Regression required:%' THEN RAISE;END IF;
 END;
END $$;