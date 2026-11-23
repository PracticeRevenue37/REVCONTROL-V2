-- PROPOSAL ONLY. NOT APPLIED. Restore the captured prior activation definition, including assigned coder access.
DO $review$
BEGIN
 IF md5(pg_get_functiondef('public.contract_activate(uuid)'::regprocedure)) IS DISTINCT FROM '75b6d9cc3ed6eb2c4aeec785f9d9570b'
 THEN RAISE EXCEPTION 'CONTRACT_ACTIVATE_BASELINE_CHANGED'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public.contract_activate(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE c payer_contracts;BEGIN SELECT * INTO c FROM payer_contracts WHERE id=p_id;IF NOT scrub_can_access(c.org_id) OR current_app_role() NOT IN('practice_owner','admin','coder') THEN RAISE EXCEPTION 'NOT_ALLOWED';END IF;PERFORM security_require_step_up();UPDATE payer_contracts SET active=true WHERE id=p_id AND NOT active;INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(auth.uid(),c.org_id,'activate_contract','payer_contracts',p_id);END $function$;$definition$;
 IF md5(pg_get_functiondef('public.contract_activate(uuid)'::regprocedure)) IS DISTINCT FROM '65d9e0451462aab02d60b6f72d1233aa'
 THEN RAISE EXCEPTION 'CONTRACT_ACTIVATE_POSTCHECK_FAILED'; END IF;
END $review$;