-- Pure calculations and privileges: no practice rows read or written.
DO $$ DECLARE r jsonb;BEGIN
 r:=public.contract_calculate('{"terms":{"reductions":[{"group":"A","factors":[1,0.5]}]}}','[{"line_no":1,"base":200,"units":1,"group":"A"},{"line_no":2,"base":100,"units":1,"group":"A"}]');
 IF (r->0->>'expected')::numeric<>200 OR (r->1->>'expected')::numeric<>50 THEN RAISE EXCEPTION 'two procedure expected 200/50';END IF;
 r:=public.contract_calculate('{"terms":{"modifiers":[{"modifier":"50","factor":2,"order":0}],"reductions":[{"group":"A","factors":[1,0.5]}]}}','[{"line_no":1,"base":150,"units":1,"group":"A"},{"line_no":2,"base":100,"units":1,"group":"A","modifiers":["50"]}]');
 IF (r->0->>'expected')::numeric<>75 OR (r->1->>'expected')::numeric<>200 THEN RAISE EXCEPTION 'modifier adjusted ranking';END IF;
 r:=public.contract_calculate('{}','[{"line_no":1,"base":null,"units":1}]');
 IF r->0->>'expected' IS NOT NULL OR r->0->>'status'<>'Not evaluated' THEN RAISE EXCEPTION 'missing rate is not zero';END IF;
 r:=public.contract_calculate('{}','[{"line_no":1,"base":91.005,"units":1}]');
 IF (r->0->>'expected')::numeric<>91.01 THEN RAISE EXCEPTION 'decimal rounding';END IF;
 IF contract_benchmark_status('commercial',119,120)<>'Below benchmark' OR contract_benchmark_status('commercial',99,120)<>'Below Medicare' OR contract_benchmark_status('commercial',120,120)<>'At or above benchmark' THEN RAISE EXCEPTION 'commercial thresholds';END IF;
 IF contract_benchmark_status('medicare_advantage',99,120)<>'Below Medicare' OR contract_benchmark_status('medicare_advantage',100,120)<>'At or above benchmark' THEN RAISE EXCEPTION 'MA threshold';END IF;
 IF has_function_privilege('authenticated','public.contract_calculate(jsonb,jsonb)','EXECUTE') OR has_function_privilege('anon','public.contract_claim_expected(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'private calculator exposed';END IF;
 IF has_table_privilege('anon','public.payer_contracts','SELECT') THEN RAISE EXCEPTION 'anonymous contracts exposed';END IF;
END $$;