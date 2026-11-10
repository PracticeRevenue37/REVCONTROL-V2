-- UNAPPLIED. Requires verified backup and separate SQL go.
-- Reuses existing admin/step-up and audit-chain trigger; no RLS changes.
CREATE OR REPLACE FUNCTION public.admin_create_prompt_version(p_task text, p_body text, p_model text, p_activate boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid; v_ver int;
BEGIN
  PERFORM public.require_admin();
  PERFORM public.security_require_step_up();
  IF p_activate IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'New versions must be inactive' USING errcode='22023';
  END IF;
  IF p_task IS NULL OR p_task NOT IN ('chart_review','narrative')
    OR p_model IS DISTINCT FROM 'claude-sonnet-5-5'
    OR p_body IS NULL OR btrim(p_body)='' THEN
    RAISE EXCEPTION 'Supported model, task and prompt required' USING errcode='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('prompt-version:'||p_task,0));
  SELECT coalesce(max(version),0)+1 INTO v_ver FROM public.prompt_versions WHERE task=p_task;
  INSERT INTO public.prompt_versions(task,version,body,model,is_active,created_by)
  VALUES(p_task,v_ver,p_body,p_model,false,auth.uid()) RETURNING id INTO v_id;
  INSERT INTO public.audit_log(actor_id,action,entity,entity_id)
  VALUES(auth.uid(),'create_prompt_version','prompt_versions',v_id);
  RETURN v_id;
END $$;
-- CREATE OR REPLACE retains current grants; no new access is granted.