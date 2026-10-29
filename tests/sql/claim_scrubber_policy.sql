-- Pure policy assertions: run only in the existing disposable CI database.
DO $$ BEGIN
 IF public.scrub_score('[]')<>0 THEN RAISE EXCEPTION 'clean score';END IF;
 IF public.scrub_score('[{"key":"NCCI","line_no":1,"category":"rule","points":25},{"key":"MUE","line_no":1,"category":"rule","points":25},{"key":"ICD","line_no":1,"category":"rule","points":25}]')<>60 THEN RAISE EXCEPTION 'rule cap';END IF;
 IF public.scrub_score('[{"key":"AUTH","line_no":1,"category":"authorization","points":25},{"key":"AUTH","line_no":2,"category":"authorization","points":25}]')<>25 THEN RAISE EXCEPTION 'auth counted twice';END IF;
 IF public.scrub_score('[{"key":"MUE","line_no":1,"category":"rule","points":25},{"key":"MUE","line_no":1,"category":"rule","points":25}]')<>25 THEN RAISE EXCEPTION 'duplicate rule';END IF;
 IF public.scrub_mods(ARRAY['25','59','25'])<>ARRAY['25','59'] THEN RAISE EXCEPTION 'modifier normalization';END IF;
 IF has_function_privilege('authenticated','public.scrub_evaluate(uuid,date)','EXECUTE') OR has_function_privilege('anon','public.scrub_evaluate(uuid,date)','EXECUTE') THEN RAISE EXCEPTION 'evaluator exposed';END IF;
 IF has_table_privilege('authenticated','public.scrub_lines','SELECT') OR has_table_privilege('anon','public.scrub_lines','SELECT') THEN RAISE EXCEPTION 'encrypted line data exposed';END IF;
END $$;
