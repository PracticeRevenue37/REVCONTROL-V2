-- PROPOSAL ONLY. Data-preserving undo; explicit selected release/candidate, no broad purge.
-- Install these guarded undo functions only with the separately reviewed forward proposal.
CREATE FUNCTION public.admin_undo_medicare_release(p_release text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r medicare_release_registry;
BEGIN
 PERFORM public.require_admin(); PERFORM public.security_require_step_up();
 SELECT * INTO r FROM medicare_release_registry WHERE release=p_release FOR UPDATE;
 IF r.release IS NULL OR NOT r.active OR r.previous_prices IS NULL THEN
  RAISE EXCEPTION 'CMS_UNDO_SNAPSHOT_REQUIRED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('cms-quarter:'||r.quarter,0));
 IF EXISTS(SELECT 1 FROM medicare_locality_prices
   WHERE service_quarter=r.quarter AND release<>r.release) THEN
  RAISE EXCEPTION 'CMS_CHANGED_SINCE_ACTIVATION'; END IF;
 DELETE FROM medicare_locality_prices WHERE service_quarter=r.quarter AND release=r.release;
 INSERT INTO medicare_locality_prices
 SELECT (jsonb_populate_record(NULL::public.medicare_locality_prices,v)).*
 FROM jsonb_array_elements(r.previous_prices) v;
 UPDATE medicare_release_registry SET active=false WHERE release=r.release;
 UPDATE medicare_release_registry SET active=true
 WHERE quarter=r.quarter AND release IN (SELECT DISTINCT v->>'release' FROM jsonb_array_elements(r.previous_prices) v);
 INSERT INTO audit_log(actor_id,action,entity)
 VALUES(auth.uid(),'cms_locality_release_undone','medicare_release_registry');
END $$;
REVOKE ALL ON FUNCTION public.admin_undo_medicare_release(text) FROM PUBLIC,anon,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.admin_undo_medicare_release(text) TO authenticated;

CREATE FUNCTION public.admin_undo_medicare_mapping(p_candidate uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c medicare_mapping_candidates;
BEGIN
 PERFORM public.require_admin(); PERFORM public.security_require_step_up();
 SELECT * INTO c FROM medicare_mapping_candidates WHERE id=p_candidate FOR UPDATE;
 IF c.id IS NULL OR c.confirmed_at IS NULL THEN RAISE EXCEPTION 'CMS_MAPPING_UNDO_REQUIRED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('cms-mapping:'||c.org_id,0));
 IF NOT EXISTS(SELECT 1 FROM medicare_practice_localities WHERE org_id=c.org_id
  AND locality=c.locality AND crosswalk_release=c.crosswalk_release
  AND confirmed_at=c.confirmed_at) THEN RAISE EXCEPTION 'CMS_MAPPING_CHANGED'; END IF;
 DELETE FROM medicare_practice_localities WHERE org_id=c.org_id;
 IF c.previous_mapping IS NOT NULL THEN
  INSERT INTO medicare_practice_localities
  SELECT (jsonb_populate_record(NULL::public.medicare_practice_localities,c.previous_mapping)).*;
 END IF;
 UPDATE medicare_mapping_candidates SET confirmed_at=NULL,confirmed_by=NULL WHERE id=c.id;
 INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),c.org_id,'cms_locality_mapping_undone','medicare_mapping_candidates',c.id);
END $$;
REVOKE ALL ON FUNCTION public.admin_undo_medicare_mapping(uuid) FROM PUBLIC,anon,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.admin_undo_medicare_mapping(uuid) TO authenticated;

-- Call only with the explicitly reviewed release ID / candidate UUID and fresh admin proof.
-- Keep registry/stage/candidate tables, hashes, previous snapshots and audit evidence.
-- Rolling back code removes access to the new controls; no stored evidence is dropped.