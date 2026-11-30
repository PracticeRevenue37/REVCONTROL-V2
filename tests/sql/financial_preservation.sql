-- DISPOSABLE DATABASE ONLY, after separately reviewed Phase A proposal is installed. No hosted fallback.
\set ON_ERROR_STOP 1
begin;
DO $$
DECLARE o uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
BEGIN
 INSERT INTO public.organizations(id,name,is_test) VALUES(o,'Synthetic Preservation Fixture',true);
 -- Current-version BAA (agreement + details) before any file insert; no trigger bypass. Rolled back.
 INSERT INTO auth.users(id,email) VALUES(r,'preservation-owner@ci-test.invalid');
 INSERT INTO public.profiles(id,org_id,role) VALUES(r,o,'practice_owner')
   ON CONFLICT (id) DO UPDATE SET org_id=EXCLUDED.org_id, role=EXCLUDED.role;
 INSERT INTO public.baa_agreements(id,org_id,baa_version,signer_id,signer_name,signer_title,signed_ip,signed_at)
   VALUES(d,o,'2026-11-30',r,'Synthetic Owner','Owner','192.0.2.10',now());
 INSERT INTO public.baa_acceptance_details(agreement_id,text_sha256,client_entity_name,client_address,client_npi_tin,client_signature,signer_email,authority_confirmed)
   VALUES(d,'3a76423288d1101c105e75a3c087d53ecc0cdfd92731682f9f56381c0039de6f','Synthetic Preservation Fixture','1 Synthetic Way','123456789','/s/ Synthetic Owner','preservation-owner@ci-test.invalid',true);
 d:=gen_random_uuid(); r:=gen_random_uuid();
 INSERT INTO public.files(id,org_id,storage_path,original_name) VALUES(f,o,o::text||'/synthetic','synthetic.csv');
 INSERT INTO public.denials(id,org_id,source_file_id,denied_amount) VALUES(d,o,f,25);
 INSERT INTO public.remits(id,org_id,source_file_id,paid) VALUES(r,o,f,25);
 BEGIN DELETE FROM public.files WHERE id=f;
  RAISE EXCEPTION 'File hard deletion unexpectedly succeeded';
 EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 BEGIN DELETE FROM public.denials WHERE id=d;
  RAISE EXCEPTION 'Denial deletion unexpectedly succeeded';
 EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 BEGIN DELETE FROM public.remits WHERE id=r;
  RAISE EXCEPTION 'Payment deletion unexpectedly succeeded';
 EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 IF NOT EXISTS(SELECT 1 FROM public.files WHERE id=f)
 OR NOT EXISTS(SELECT 1 FROM public.denials WHERE id=d AND denied_amount=25)
 OR NOT EXISTS(SELECT 1 FROM public.remits WHERE id=r AND paid=25) THEN
  RAISE EXCEPTION 'Financial fixture was lost'; END IF;
 IF (SELECT confdeltype FROM pg_constraint WHERE conname='appeals_denial_id_fkey' AND conrelid='public.appeals'::regclass)<>'r' THEN
  RAISE EXCEPTION 'Denial appeal dependency is not RESTRICT'; END IF;
 RAISE NOTICE 'FINANCIAL PRESERVATION PASSED';
END $$;
rollback;