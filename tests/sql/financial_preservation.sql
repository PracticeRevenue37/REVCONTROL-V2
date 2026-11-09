-- DISPOSABLE DATABASE ONLY, after separately reviewed Phase A proposal is installed. No hosted fallback.
\set ON_ERROR_STOP 1
begin;
DO $$
DECLARE o uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
BEGIN
 INSERT INTO public.organizations(id,name,is_test) VALUES(o,'Synthetic Preservation Fixture',true);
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