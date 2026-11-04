CREATE TABLE public.summit_demo_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid NOT NULL REFERENCES public.organizations(id),
 created_at timestamptz NOT NULL DEFAULT now(), removed_at timestamptz,
 file_ids uuid[] NOT NULL DEFAULT '{}', run_ids uuid[] NOT NULL DEFAULT '{}', claim_ids uuid[] NOT NULL DEFAULT '{}', snapshot_ids uuid[] NOT NULL DEFAULT '{}',
 ledger_backup jsonb NOT NULL DEFAULT '[]', remit_backup jsonb NOT NULL DEFAULT '[]', line_backup jsonb NOT NULL DEFAULT '[]',
 event_floor bigint NOT NULL DEFAULT 0, previous_plan text NOT NULL,
 CHECK (org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'::uuid)
);
GRANT SELECT ON public.summit_demo_batches TO authenticated;
GRANT ALL ON public.summit_demo_batches TO service_role;
ALTER TABLE public.summit_demo_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY summit_demo_admin_read ON public.summit_demo_batches FOR SELECT TO authenticated USING(public.is_admin());
-- Owners, members, coders and sales cannot read backups or write demo batches.
CREATE UNIQUE INDEX summit_demo_one_active ON public.summit_demo_batches(org_id) WHERE removed_at IS NULL;
CREATE FUNCTION public.summit_demo_active(p_org uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.can_manage_actions(p_org) THEN RAISE EXCEPTION 'Forbidden' USING errcode='42501'; END IF;
 RETURN EXISTS(SELECT 1 FROM summit_demo_batches WHERE org_id=p_org AND removed_at IS NULL);
END $$;
REVOKE ALL ON FUNCTION public.summit_demo_active(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.summit_demo_active(uuid) TO authenticated;
CREATE FUNCTION public.admin_remove_summit_demo(p_org uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b summit_demo_batches; r record;
BEGIN
 PERFORM public.require_admin(); PERFORM public.security_require_step_up();
 IF p_org IS DISTINCT FROM '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'::uuid OR NOT EXISTS(SELECT 1 FROM organizations WHERE id=p_org AND is_test FOR UPDATE) THEN RAISE EXCEPTION 'Demo removal requires the designated Test practice' USING errcode='42501'; END IF;
 SELECT * INTO b FROM summit_demo_batches WHERE org_id=p_org AND removed_at IS NULL FOR UPDATE;
 IF b.id IS NULL THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM audit_runs WHERE org_id=p_org AND NOT(id=ANY(b.run_ids)) AND (baseline_run_id=ANY(b.run_ids) OR previous_run_id=ANY(b.run_ids) OR source_run_id=ANY(b.run_ids)))
 OR EXISTS(SELECT 1 FROM sample_encounters WHERE claim_id=ANY(b.claim_ids) AND NOT(run_id=ANY(b.run_ids)))
 OR EXISTS(SELECT 1 FROM appeals a JOIN denials d ON d.id=a.denial_id JOIN claim_lines l ON l.id=d.claim_line_id WHERE l.claim_id=ANY(b.claim_ids)) THEN RAISE EXCEPTION 'Demo records have later dependent activity; removal stopped safely' USING errcode='23503'; END IF;
 DELETE FROM recovery_events WHERE org_id=p_org AND id>b.event_floor AND ledger_id IN (SELECT (x->>'id')::uuid FROM jsonb_array_elements(b.ledger_backup) x);
 DELETE FROM recovery_ledger WHERE org_id=p_org AND (run_id=ANY(b.run_ids) OR claim_line_id IN(SELECT id FROM claim_lines WHERE claim_id=ANY(b.claim_ids)));
 DELETE FROM exclusion_checks WHERE org_id=p_org AND run_id=ANY(b.run_ids);
 DELETE FROM audit_runs WHERE org_id=p_org AND id=ANY(b.run_ids);
 DELETE FROM denials WHERE org_id=p_org AND claim_line_id IN(SELECT id FROM claim_lines WHERE claim_id=ANY(b.claim_ids));
 DELETE FROM remits WHERE org_id=p_org AND claim_line_id IN(SELECT id FROM claim_lines WHERE claim_id=ANY(b.claim_ids));
 DELETE FROM claims WHERE org_id=p_org AND id=ANY(b.claim_ids);
 DELETE FROM ar_snapshots WHERE org_id=p_org AND id=ANY(b.snapshot_ids);
 FOR r IN SELECT * FROM jsonb_populate_recordset(NULL::public.remits,b.remit_backup) LOOP
 UPDATE remits SET source_file_id=r.source_file_id,claim_status_code=r.claim_status_code,billed=r.billed,allowed=r.allowed,paid=r.paid,patient_resp=r.patient_resp,adjustments=r.adjustments,rarc=r.rarc,check_date=r.check_date,check_number=r.check_number WHERE id=r.id AND org_id=p_org;
 END LOOP;
 FOR r IN SELECT * FROM jsonb_populate_recordset(NULL::public.claim_lines,b.line_backup) LOOP
 UPDATE claim_lines SET allowed=r.allowed,paid=r.paid,carc=r.carc,rarc=r.rarc WHERE id=r.id AND org_id=p_org;
 END LOOP;
 FOR r IN SELECT * FROM jsonb_populate_recordset(NULL::public.recovery_ledger,b.ledger_backup) LOOP
 UPDATE recovery_ledger SET status=r.status,recovered_amount=r.recovered_amount,evidence=r.evidence,identified_at=r.identified_at,recovered_at=r.recovered_at,title=r.title,notes=r.notes,updated_at=r.updated_at WHERE id=r.id AND org_id=p_org;
 END LOOP;
 DELETE FROM files WHERE org_id=p_org AND id=ANY(b.file_ids);
 DELETE FROM monitoring_alerts WHERE org_id=p_org AND month BETWEEN '2025-11-01' AND '2026-10-01';
 DELETE FROM monthly_metrics WHERE org_id=p_org AND month BETWEEN '2025-11-01' AND '2026-10-01';
 PERFORM set_config('app.allow_plan','on',true); UPDATE organizations SET plan=b.previous_plan WHERE id=p_org; PERFORM set_config('app.allow_plan','',true);
 UPDATE summit_demo_batches SET removed_at=now(),ledger_backup='[]',remit_backup='[]',line_backup='[]' WHERE id=b.id;
 INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(auth.uid(),p_org,'remove_demo_data','summit_demo_batches',b.id);
END $$;
REVOKE ALL ON FUNCTION public.admin_remove_summit_demo(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_remove_summit_demo(uuid) TO authenticated;
-- Prevent demo-generated mail and conversion/CRM work at the outbox boundary; unrelated practices are unchanged.
CREATE FUNCTION public.summit_demo_block_outbound() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'::uuid AND EXISTS(SELECT 1 FROM organizations WHERE id=NEW.org_id AND is_test) AND EXISTS(SELECT 1 FROM summit_demo_batches WHERE org_id=NEW.org_id AND removed_at IS NULL) THEN RETURN NULL; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.summit_demo_block_outbound() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER summit_demo_no_email BEFORE INSERT ON public.email_outbox FOR EACH ROW EXECUTE FUNCTION public.summit_demo_block_outbound();
CREATE TRIGGER summit_demo_no_conversion BEFORE INSERT ON public.conversion_events FOR EACH ROW EXECUTE FUNCTION public.summit_demo_block_outbound();
CREATE TRIGGER summit_demo_no_crm BEFORE INSERT ON public.crm_sync_log FOR EACH ROW EXECUTE FUNCTION public.summit_demo_block_outbound();