ALTER TABLE public.security_session_proofs ADD COLUMN verification_method text NOT NULL DEFAULT 'unknown';
ALTER TABLE public.summit_demo_batches ADD COLUMN setup_finished_at timestamptz;
CREATE FUNCTION public.admin_finish_summit_demo(p_org uuid, p_check_only boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b summit_demo_batches; r record; l record; rm remits; v_payload jsonb; v_report uuid; v_stats jsonb;
 v_total numeric; v_goal numeric; v_paid numeric:=0; v_partial integer:=0; v_n integer:=0; v_date date; v_amount numeric; v_result jsonb; v_file uuid;
BEGIN
 PERFORM public.require_admin(); PERFORM public.security_require_step_up();
 IF NOT EXISTS(SELECT 1 FROM security_session_proofs WHERE session_id=nullif(auth.jwt()->>'session_id','')::uuid AND user_id=auth.uid() AND verification_method='mfa' AND verified_at>now()-interval '5 minutes') THEN RAISE EXCEPTION 'Authenticator verification required' USING errcode='42501'; END IF;
 IF p_org IS DISTINCT FROM '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'::uuid OR NOT EXISTS(SELECT 1 FROM organizations WHERE id=p_org AND is_test FOR UPDATE) THEN RAISE EXCEPTION 'Designated Test practice required' USING errcode='42501'; END IF;
 SELECT * INTO b FROM summit_demo_batches WHERE org_id=p_org AND removed_at IS NULL FOR UPDATE;
 IF b.id IS NULL OR cardinality(b.run_ids)<>12 THEN RAISE EXCEPTION 'Active twelve-month demo required' USING errcode='22023'; END IF;
 IF b.setup_finished_at IS NOT NULL THEN RETURN jsonb_build_object('already_finished',true,'recovery',public._recovery_stats(ARRAY[p_org])); END IF;
 IF (SELECT count(DISTINCT monitoring_month) FROM audit_runs WHERE id=ANY(b.run_ids) AND org_id=p_org AND tier=1 AND monitoring_month BETWEEN '2025-11-01' AND '2026-10-01')<>12 OR (SELECT count(*) FROM engine_jobs WHERE run_id=ANY(b.run_ids) AND status='complete')<144 OR EXISTS(SELECT 1 FROM engine_jobs WHERE run_id=ANY(b.run_ids) AND status<>'complete') THEN RAISE EXCEPTION 'Demo engines incomplete' USING errcode='22023'; END IF;
 BEGIN
 FOR r IN SELECT e.id FROM exclusion_checks e WHERE e.org_id=p_org AND e.run_id=ANY(b.run_ids) AND e.result<>'clear' AND e.review_decision IS NULL
 AND ((e.subject_type='provider' AND e.subject_id='362dc8ee-70af-4bbe-9a72-d2f5155ff3dd' AND e.subject_name='Dr Alice Smith') OR (e.subject_type='staff' AND e.subject_id='eea5b672-4f89-4b2f-8c5b-8058894fb090' AND e.subject_name='Maria Gonzalez')) ORDER BY e.checked_at,e.id LOOP
 IF EXISTS(SELECT 1 FROM exclusion_checks WHERE id=r.id AND review_decision IS NULL) THEN PERFORM public.admin_review_exclusion(r.id,'cleared','fictional test provider'); END IF;
 END LOOP;
 FOR r IN SELECT * FROM audit_runs WHERE id=ANY(b.run_ids) AND org_id=p_org ORDER BY monitoring_month LOOP
 IF r.monitoring_review_cleared_at IS NULL THEN PERFORM public.admin_release_monitoring_review(r.id,'Demo data'); END IF;
 IF public.run_hold_reason(r.id) IS NOT NULL THEN RAISE EXCEPTION 'Unresolved report hold' USING errcode='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM reports WHERE run_id=r.id AND published_at IS NOT NULL AND unpublished_at IS NULL) THEN
 v_payload:=public.build_report_payload(r.id);
 v_payload:=v_payload||jsonb_build_object('demo_data',true);
 INSERT INTO reports(run_id,org_id,version,payload,published_at,hold_reason,change_note,published_by) VALUES(r.id,p_org,1,v_payload,now(),NULL,'Demo data',auth.uid()) RETURNING id INTO v_report;
 UPDATE audit_runs SET status='complete',finished_at=now() WHERE id=r.id;
 INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(auth.uid(),p_org,'publish_report','reports',v_report);
 END IF;
 END LOOP;
 INSERT INTO files(org_id,uploaded_by,storage_path,original_name,detected_type,status,row_count,validation_status) VALUES(p_org,auth.uid(),p_org::text||'/demo-followup-'||b.id::text||'.835','DEMO synthetic follow-up 835','835','parsed',0,'valid') RETURNING id INTO v_file;
 UPDATE summit_demo_batches SET file_ids=array_append(file_ids,v_file) WHERE id=b.id;
 SELECT coalesce(sum(identified_amount),0) INTO v_total FROM recovery_ledger WHERE org_id=p_org;
 v_goal:=round(v_total*0.45,2);
 FOR l IN SELECT x.* FROM recovery_ledger x WHERE x.org_id=p_org AND x.kind IN ('denial','underpayment') AND x.status='identified' AND x.run_id=ANY(b.run_ids) AND EXISTS(SELECT 1 FROM claim_lines cl WHERE cl.id=x.claim_line_id AND cl.org_id=p_org AND cl.claim_id=ANY(b.claim_ids)) AND coalesce(x.target_amount,x.identified_amount)>0 AND (x.baseline_check_date IS NULL OR x.baseline_check_date<='2026-10-15') ORDER BY md5(x.id::text) LOOP
 SELECT * INTO rm FROM remits WHERE org_id=p_org AND claim_line_id=l.claim_line_id ORDER BY check_date DESC NULLS LAST,id LIMIT 1;
 IF rm.id IS NULL THEN CONTINUE; END IF;
 v_amount:=round(coalesce(l.target_amount,l.identified_amount),2);
 IF v_paid+v_amount<=v_goal THEN v_paid:=v_paid+v_amount;
 ELSIF v_partial<3 THEN v_amount:=round(v_amount*0.35,2); v_partial:=v_partial+1;
 ELSE CONTINUE; END IF;
 IF v_amount<=0 THEN CONTINUE; END IF;
 v_date:=greatest(coalesce(l.baseline_check_date+7,'2026-09-01'::date),'2026-09-01'::date+7*(v_n%8));
 UPDATE recovery_ledger SET identified_at=v_date-(14+7*(v_n%4)) WHERE id=l.id AND run_id=ANY(b.run_ids);
 INSERT INTO remits(org_id,claim_line_id,source_file_id,payer_id,claim_status_code,billed,allowed,paid,patient_resp,adjustments,rarc,check_date,check_number) VALUES(p_org,l.claim_line_id,v_file,rm.payer_id,rm.claim_status_code,rm.billed,rm.allowed,round(l.baseline_paid+v_amount,2),rm.patient_resp,rm.adjustments,rm.rarc,v_date,'DEMO-835-'||b.id::text||'-'||v_n);
 v_n:=v_n+1;
 END LOOP;
 v_stats:=public._recovery_stats(ARRAY[p_org]);
 IF coalesce((v_stats->>'recovered_pct')::numeric,0) NOT BETWEEN 40 AND 50 OR v_partial<3 THEN RAISE EXCEPTION 'Demo recovery coverage could not be verified' USING errcode='22023'; END IF;
 UPDATE files SET row_count=v_n WHERE id=v_file;
 UPDATE summit_demo_batches SET setup_finished_at=now() WHERE id=b.id;
 INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(auth.uid(),p_org,'finish_demo_setup','summit_demo_batches',b.id);
 v_result:=jsonb_build_object('reports',12,'payment_lines',v_n,'recovery',v_stats,'check_only',p_check_only);
 IF p_check_only THEN RAISE EXCEPTION 'DEMO_CHECK_ROLLBACK' USING errcode='P0001'; END IF;
 EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM<>'DEMO_CHECK_ROLLBACK' THEN RAISE; END IF;
 END;
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.admin_finish_summit_demo(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_finish_summit_demo(uuid,boolean) TO authenticated;