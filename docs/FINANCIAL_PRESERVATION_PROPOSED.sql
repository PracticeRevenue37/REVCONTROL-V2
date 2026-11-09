-- REVIEW ONLY. UNAPPLIED. No migration number assigned.
-- Phase A safety stop / archival proposal. Apply ONLY after backup evidence, disposable tests and SQL go.
-- Recovery normalization, payment ingestion and PHI-retention execution are NOT certified by this package.
-- No existing RLS, engine SQL, dollar math, stored financial rows or reports are changed.

ALTER TABLE public.files ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS deleted_by uuid;
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS delete_reason text;

CREATE OR REPLACE FUNCTION public.archive_uploaded_file(p_file uuid,p_filename text,p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f public.files; n integer;
BEGIN
 PERFORM public.security_require_step_up();
 SELECT * INTO f FROM public.files WHERE id=p_file FOR UPDATE;
 IF NOT FOUND OR NOT public.is_practice_user(f.org_id)
 OR NOT (public.is_org_owner(f.org_id) OR public.is_admin()) THEN
  RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
 IF NOT public.feature_enabled('safe_file_archival',f.org_id) THEN
  RAISE EXCEPTION 'Archival is off' USING ERRCODE='P0402'; END IF;
 IF p_filename IS DISTINCT FROM f.original_name OR p_reason IS NULL
 OR length(btrim(p_reason)) NOT BETWEEN 1 AND 140
 OR p_reason ~ '[[:cntrl:]]' OR p_reason ~ '[0-9]' THEN
  RAISE EXCEPTION 'Invalid confirmation' USING ERRCODE='22023'; END IF;
 -- Reasons use a controlled vocabulary; never store free patient text in the activity log.
 IF p_reason NOT IN ('Practice request','Wrong practice','Duplicate','Other') THEN
  RAISE EXCEPTION 'Use a listed reason' USING ERRCODE='22023'; END IF;
 WITH RECURSIVE descendants AS (
  SELECT id FROM public.files WHERE id=p_file AND org_id=f.org_id
  UNION SELECT c.id FROM public.files c JOIN descendants d ON c.parent_file_id=d.id WHERE c.org_id=f.org_id
 ) UPDATE public.files SET deleted_at=coalesce(deleted_at,now()),deleted_by=coalesce(deleted_by,auth.uid()),
 delete_reason=coalesce(delete_reason,p_reason) WHERE id IN (SELECT id FROM descendants);
 GET DIAGNOSTICS n=ROW_COUNT;
 INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),f.org_id,'file_archived','files',p_file);
 RETURN p_file;
END $$;
REVOKE ALL ON FUNCTION public.archive_uploaded_file(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.archive_uploaded_file(uuid,text,text) TO authenticated,service_role;

-- Legacy callers must fail closed. Returning an object path would allow old clients to erase retained storage.
CREATE OR REPLACE FUNCTION public.delete_file(p_file_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN RAISE EXCEPTION 'Use archival; financial records must be preserved' USING ERRCODE='P0403'; END $$;
REVOKE ALL ON FUNCTION public.delete_file(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_file(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.replace_uploaded_files(p_new uuid,p_old uuid[]) RETURNS text[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN RAISE EXCEPTION 'Replace needs financial provenance review; keep both' USING ERRCODE='P0403'; END $$;
REVOKE ALL ON FUNCTION public.replace_uploaded_files(uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.replace_uploaded_files(uuid,uuid[]) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.files_refuse_hard_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 -- Refuse even unreferenced metadata: archival retains bytes and descendant provenance.
 RAISE EXCEPTION 'Hard deletion requires reviewed retention/provenance procedure' USING ERRCODE='P0403';
END $$;
REVOKE ALL ON FUNCTION public.files_refuse_hard_delete() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER files_financial_preservation BEFORE DELETE ON public.files
FOR EACH ROW EXECUTE FUNCTION public.files_refuse_hard_delete();

ALTER TABLE public.appeals DROP CONSTRAINT appeals_denial_id_fkey;
ALTER TABLE public.appeals ADD CONSTRAINT appeals_denial_id_fkey
 FOREIGN KEY(denial_id) REFERENCES public.denials(id) ON DELETE RESTRICT;
ALTER TABLE public.recovery_ledger DROP CONSTRAINT recovery_ledger_appeal_id_fkey;
ALTER TABLE public.recovery_ledger ADD CONSTRAINT recovery_ledger_appeal_id_fkey
 FOREIGN KEY(appeal_id) REFERENCES public.appeals(id) ON DELETE RESTRICT;
ALTER TABLE public.recovery_ledger DROP CONSTRAINT recovery_ledger_claim_line_id_fkey;
ALTER TABLE public.recovery_ledger ADD CONSTRAINT recovery_ledger_claim_line_id_fkey
 FOREIGN KEY(claim_line_id) REFERENCES public.claim_lines(id) ON DELETE RESTRICT;
ALTER TABLE public.recovery_events DROP CONSTRAINT recovery_events_ledger_id_fkey;
ALTER TABLE public.recovery_events ADD CONSTRAINT recovery_events_ledger_id_fkey
 FOREIGN KEY(ledger_id) REFERENCES public.recovery_ledger(id) ON DELETE RESTRICT;
ALTER TABLE public.appeal_status_events DROP CONSTRAINT appeal_status_events_appeal_id_fkey;
ALTER TABLE public.appeal_status_events ADD CONSTRAINT appeal_status_events_appeal_id_fkey
 FOREIGN KEY(appeal_id) REFERENCES public.appeals(id) ON DELETE RESTRICT;

CREATE OR REPLACE FUNCTION public.financial_refuse_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN RAISE EXCEPTION 'Financial history deletion requires engineering review' USING ERRCODE='P0403'; END $$;
REVOKE ALL ON FUNCTION public.financial_refuse_delete() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER denials_preserve_history BEFORE DELETE ON public.denials FOR EACH ROW EXECUTE FUNCTION public.financial_refuse_delete();
CREATE TRIGGER remits_preserve_history BEFORE DELETE ON public.remits FOR EACH ROW EXECUTE FUNCTION public.financial_refuse_delete();
CREATE TRIGGER appeals_preserve_history BEFORE DELETE ON public.appeals FOR EACH ROW EXECUTE FUNCTION public.financial_refuse_delete();
CREATE TRIGGER recovery_preserve_history BEFORE DELETE ON public.recovery_ledger FOR EACH ROW EXECUTE FUNCTION public.financial_refuse_delete();
CREATE TRIGGER recovery_events_preserve_history BEFORE DELETE ON public.recovery_events FOR EACH ROW EXECUTE FUNCTION public.financial_refuse_delete();
CREATE TRIGGER appeal_events_preserve_history BEFORE DELETE ON public.appeal_status_events FOR EACH ROW EXECUTE FUNCTION public.financial_refuse_delete();

CREATE OR REPLACE FUNCTION public.bind_upload_content(p_file uuid,p_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f public.files; existing uuid;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
 IF p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid hash' USING ERRCODE='22023'; END IF;
 SELECT * INTO f FROM public.files WHERE id=p_file;
 IF NOT FOUND OR f.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'File unavailable' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(f.org_id::text||p_hash,0));
 SELECT id INTO existing FROM public.files WHERE org_id=f.org_id AND id<>p_file
 AND content_sha256=p_hash AND deleted_at IS NULL
 AND status IN ('uploaded','quarantined','parsing','parsed','needs_mapping') ORDER BY created_at,id LIMIT 1;
 IF existing IS NOT NULL THEN RETURN existing; END IF;
 UPDATE public.files SET content_sha256=p_hash WHERE id=p_file;
 RETURN p_file;
END $$;
REVOKE ALL ON FUNCTION public.bind_upload_content(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bind_upload_content(uuid,text) TO service_role;

-- Guard the old purge routines too: direct RPC callers must not bypass preview maintenance holds.
CREATE OR REPLACE FUNCTION public.purge_org_phi(p_org uuid,p_reason text) RETURNS text[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN RAISE EXCEPTION 'Retention requires financial and PHI review' USING ERRCODE='P0403'; END $$;
REVOKE ALL ON FUNCTION public.purge_org_phi(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.purge_org_phi(uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.retention_redact_reports(p_org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN RAISE EXCEPTION 'Stored report totals and history must be preserved' USING ERRCODE='P0403'; END $$;
REVOKE ALL ON FUNCTION public.retention_redact_reports(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_redact_reports(uuid) TO service_role;

-- Selection only, never purge. Non-client policy matches current public privacy/security promises.
CREATE OR REPLACE FUNCTION public.retention_due() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT o.id FROM public.organizations o WHERE NOT coalesce(o.is_internal,false)
 AND NOT coalesce(o.is_client,false) AND o.phi_purged_at IS NULL
 AND EXISTS(SELECT 1 FROM public.files f WHERE f.org_id=o.id)
 AND (SELECT max(r.published_at) FROM public.reports r WHERE r.org_id=o.id AND r.unpublished_at IS NULL)
 <now()-make_interval(days=>get_setting('retention.days_after_release',90)::integer)
$$;
REVOKE ALL ON FUNCTION public.retention_due() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_due() TO service_role;
CREATE OR REPLACE FUNCTION public.scrub_due_files() RETURNS TABLE(id uuid,org_id uuid,storage_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT f.id,f.org_id,f.storage_path FROM public.files f JOIN public.organizations o ON o.id=f.org_id
 WHERE f.intake_purpose='pre_submission' AND NOT coalesce(o.is_internal,false) AND NOT coalesce(o.is_client,false)
 AND f.created_at<now()-make_interval(days=>get_setting('retention.days_after_release',90)::integer) LIMIT 100
$$;
REVOKE ALL ON FUNCTION public.scrub_due_files() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.scrub_due_files() TO service_role;

-- Separate reviewed configuration transaction (not schema-only migration-tool input):
-- INSERT INTO public.engine_settings(key,value) VALUES('retention.days_after_release','90'::jsonb)
-- ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now();
-- Flags safe_file_archival and canonical_recovery must be inserted disabled through existing audited admin controls.
-- No feature activation, merge, payment certification or raw-PHI purge is authorized here.