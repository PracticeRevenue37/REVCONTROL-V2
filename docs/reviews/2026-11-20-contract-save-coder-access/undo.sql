-- PROPOSAL ONLY. NOT APPLIED. Restore the exact captured prior contract_save definition, including coder access.
DO $review$
BEGIN
 IF md5(pg_get_functiondef('public.contract_save(uuid,jsonb,boolean)'::regprocedure)) IS DISTINCT FROM '3b7730b30b8d697d242fd49a1f1a4d60'
 THEN RAISE EXCEPTION 'CONTRACT_SAVE_BASELINE_CHANGED'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public.contract_save(p_org uuid, p_payload jsonb, p_activate boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE id uuid;p uuid:=(p_payload->>'payer_id')::uuid;v integer;BEGIN IF NOT scrub_can_access(p_org) OR current_app_role() NOT IN('practice_owner','admin','coder') THEN RAISE EXCEPTION 'NOT_ALLOWED';END IF;PERFORM security_require_step_up();PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text||p,0));SELECT coalesce(max(version),0)+1 INTO v FROM payer_contracts WHERE org_id=p_org AND payer_id=p;INSERT INTO payer_contracts(org_id,payer_id,version,effective_from,effective_to,active,basis,multiplier,locality,plan_type,terms,rates,source,created_by) VALUES(p_org,p,v,(p_payload->>'effective_from')::date,(nullif(p_payload->>'effective_to',''))::date,p_activate,p_payload->>'basis',(p_payload->>'multiplier')::numeric,p_payload->>'locality',p_payload->>'plan_type',p_payload->'terms',p_payload->'rates',p_payload->>'source',auth.uid()) RETURNING payer_contracts.id INTO id;INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(auth.uid(),p_org,'save_contract_version','payer_contracts',id);RETURN id;END $function$;$definition$;
 IF md5(pg_get_functiondef('public.contract_save(uuid,jsonb,boolean)'::regprocedure)) IS DISTINCT FROM '87e7d35128b915af903fec7fd85d6ee6'
 THEN RAISE EXCEPTION 'CONTRACT_SAVE_POSTCHECK_FAILED'; END IF;
END $review$;
