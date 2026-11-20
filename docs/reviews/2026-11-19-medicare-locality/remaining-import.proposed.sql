-- PROPOSAL ONLY. Requires the separate unapplied fix.sql foundation first.
-- Empty release registry: no checksum, CMS edition or row count is invented.
DO $$ BEGIN
 IF to_regclass('public.medicare_locality_prices') IS NULL OR
    to_regclass('public.medicare_practice_localities') IS NULL THEN
  RAISE EXCEPTION 'LOCALITY_FOUNDATION_REQUIRED'; END IF;
END $$;

CREATE TABLE public.medicare_release_registry (
 release text PRIMARY KEY,
 quarter date NOT NULL,
 source_url text NOT NULL CHECK(source_url LIKE 'https://www.cms.gov/%'),
 expected_sha256 text NOT NULL CHECK(expected_sha256 ~ '^[0-9a-f]{64}$'),
 expected_rows integer NOT NULL CHECK(expected_rows>0),
 basis text NOT NULL CHECK(basis='standard-non-qp'),
 verified_sha256 text,
 staged_complete boolean NOT NULL DEFAULT false,
 active boolean NOT NULL DEFAULT false,
 previous_prices jsonb,
 activated_by uuid,
 activated_at timestamptz
);
GRANT ALL ON public.medicare_release_registry TO service_role;
REVOKE ALL ON public.medicare_release_registry FROM PUBLIC,anon,authenticated,sandbox_exec;
ALTER TABLE public.medicare_release_registry ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.medicare_release_stage (
 release text NOT NULL REFERENCES public.medicare_release_registry(release),
 locality text NOT NULL CHECK(locality ~ '^[0-9]{7}$' AND locality<>'0000000'),
 cpt text NOT NULL CHECK(cpt ~ '^[A-Z0-9]{5}$'),
 modifier text NOT NULL DEFAULT '' CHECK(modifier ~ '^([A-Z0-9]{2})?$'),
 nonfacility_rate numeric(12,2) CHECK(nonfacility_rate>=0),
 facility_rate numeric(12,2) CHECK(facility_rate>=0),
 mpi text NOT NULL CHECK(mpi ~ '^[0-9]$'),
 PRIMARY KEY(release,locality,cpt,modifier),
 CHECK(nonfacility_rate IS NOT NULL OR facility_rate IS NOT NULL)
);
GRANT ALL ON public.medicare_release_stage TO service_role;
REVOKE ALL ON public.medicare_release_stage FROM PUBLIC,anon,authenticated,sandbox_exec;
ALTER TABLE public.medicare_release_stage ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.medicare_mapping_candidates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 org_id uuid NOT NULL REFERENCES public.organizations(id),
 locality text NOT NULL CHECK(locality ~ '^[0-9]{7}$' AND locality<>'0000000'),
 crosswalk_release text NOT NULL,
 location_fingerprint text NOT NULL CHECK(location_fingerprint ~ '^[0-9a-f]{32}$'),
 all_locations_verified boolean NOT NULL DEFAULT false,
 previous_mapping jsonb,
 confirmed_at timestamptz,
 confirmed_by uuid
);
GRANT ALL ON public.medicare_mapping_candidates TO service_role;
REVOKE ALL ON public.medicare_mapping_candidates FROM PUBLIC,anon,authenticated,sandbox_exec;
ALTER TABLE public.medicare_mapping_candidates ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.admin_activate_medicare_release(p_release text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r medicare_release_registry; n integer;
BEGIN
 PERFORM public.require_admin();
 PERFORM public.security_require_step_up();
 SELECT * INTO r FROM medicare_release_registry WHERE release=p_release FOR UPDATE;
 IF r.release IS NULL OR r.active OR NOT r.staged_complete OR
    r.verified_sha256 IS DISTINCT FROM r.expected_sha256 THEN
  RAISE EXCEPTION 'CMS_RELEASE_NOT_VERIFIED'; END IF;
 IF r.quarter<>date_trunc('quarter',r.quarter::timestamp)::date THEN
  RAISE EXCEPTION 'CMS_QUARTER_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('cms-quarter:'||r.quarter,0));
 SELECT count(*) INTO n FROM medicare_release_stage WHERE release=p_release;
 IF n<>r.expected_rows THEN RAISE EXCEPTION 'CMS_ROW_COUNT_MISMATCH'; END IF;
 UPDATE medicare_release_registry SET previous_prices=coalesce((
  SELECT jsonb_agg(to_jsonb(p) ORDER BY locality,cpt,modifier)
  FROM medicare_locality_prices p WHERE service_quarter=r.quarter),'[]'::jsonb)
 WHERE release=p_release;
 DELETE FROM medicare_locality_prices WHERE service_quarter=r.quarter;
 INSERT INTO medicare_locality_prices(locality,service_quarter,cpt,modifier,
  nonfacility_rate,facility_rate,mpi,release,source,sha256)
 SELECT locality,r.quarter,cpt,modifier,nonfacility_rate,facility_rate,mpi,
  r.release,r.source_url,r.expected_sha256 FROM medicare_release_stage WHERE release=p_release;
 IF (SELECT count(*) FROM medicare_locality_prices WHERE service_quarter=r.quarter)<>n THEN
  RAISE EXCEPTION 'CMS_ACTIVATION_COUNT_MISMATCH'; END IF;
 UPDATE medicare_release_registry SET active=false WHERE quarter=r.quarter AND active;
 UPDATE medicare_release_registry SET active=true,activated_by=auth.uid(),activated_at=now()
 WHERE release=p_release;
 INSERT INTO audit_log(actor_id,action,entity)
 VALUES(auth.uid(),'cms_locality_activated:'||r.expected_sha256||':'||n,'medicare_release_registry');
 -- Feature remains OFF; no engine/report invocation occurs here.
END $$;
REVOKE ALL ON FUNCTION public.admin_activate_medicare_release(text) FROM PUBLIC,anon,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.admin_activate_medicare_release(text) TO authenticated;

CREATE FUNCTION public.admin_confirm_medicare_mapping(p_candidate uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c medicare_mapping_candidates; fingerprint text;
BEGIN
 PERFORM public.require_admin(); PERFORM public.security_require_step_up();
 SELECT * INTO c FROM medicare_mapping_candidates WHERE id=p_candidate FOR UPDATE;
 IF c.id IS NULL OR NOT c.all_locations_verified OR c.confirmed_at IS NOT NULL THEN
  RAISE EXCEPTION 'VERIFIED_SINGLE_LOCALITY_CANDIDATE_REQUIRED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('cms-mapping:'||c.org_id,0));
 IF NOT EXISTS(SELECT 1 FROM locations WHERE org_id=c.org_id) THEN
  RAISE EXCEPTION 'SERVICE_LOCATIONS_REQUIRED'; END IF;
 SELECT md5(coalesce(jsonb_agg(to_jsonb(l) ORDER BY id)::text,'[]')) INTO fingerprint
 FROM locations l WHERE org_id=c.org_id;
 IF fingerprint IS DISTINCT FROM c.location_fingerprint THEN
  RAISE EXCEPTION 'SERVICE_LOCATIONS_CHANGED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM medicare_locality_prices WHERE locality=c.locality) THEN
  RAISE EXCEPTION 'LOCALITY_RATES_UNAVAILABLE'; END IF;
 UPDATE medicare_mapping_candidates SET previous_mapping=(
  SELECT to_jsonb(m) FROM medicare_practice_localities m WHERE org_id=c.org_id)
 WHERE id=c.id;
 INSERT INTO medicare_practice_localities(org_id,locality,crosswalk_release,confirmed_at)
 VALUES(c.org_id,c.locality,c.crosswalk_release,now())
 ON CONFLICT(org_id) DO UPDATE SET locality=excluded.locality,
  crosswalk_release=excluded.crosswalk_release,confirmed_at=excluded.confirmed_at;
 UPDATE medicare_mapping_candidates SET confirmed_at=now(),confirmed_by=auth.uid() WHERE id=c.id;
 INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),c.org_id,'cms_locality_mapping_confirmed','medicare_mapping_candidates',c.id);
END $$;
REVOKE ALL ON FUNCTION public.admin_confirm_medicare_mapping(uuid) FROM PUBLIC,anon,sandbox_exec;
GRANT EXECUTE ON FUNCTION public.admin_confirm_medicare_mapping(uuid) TO authenticated;

-- Candidate/registry/staging writes are server-only. Populate only after verified CMS parsing.
-- No release, mapping, switch, scheduler or synthetic record is seeded by this proposal.