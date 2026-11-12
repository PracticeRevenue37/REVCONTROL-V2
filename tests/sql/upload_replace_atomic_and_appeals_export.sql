-- Upload Replace all-or-nothing + Appeals CSV row set, on Summit TEST with synthetic file rows only.
-- Always rolled back (ends with ROLLBACK_OK).
do $$
declare v_org uuid := '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'; v_admin uuid := '8b1991fb-2b32-46c8-9f74-55c156ae1f8a'; -- Summit TEST practice owner
  v_sess uuid := gen_random_uuid(); v_old1 uuid; v_old2 uuid; v_new uuid; v_bad uuid; n int; ok boolean; p text[];
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated', 'session_id', v_sess, 'aal', 'aal2')::text, true);
  insert into auth.sessions (id, user_id, created_at, updated_at) values (v_sess, v_admin, now(), now());
  insert into security_session_proofs (session_id, user_id, verified_at) values (v_sess, v_admin, now());
  -- In-transaction current-version BAA (agreement + details) so file inserts pass; always rolled back,
  -- never a real acceptance on the owner's behalf.
  with a as (insert into baa_agreements (org_id, baa_version, signer_id, signer_name, signer_title, signed_ip, signed_at)
    values (v_org, '2026-11-10', v_admin, 'Synthetic Fixture', 'Owner', '192.0.2.10', now()) returning id)
  insert into baa_acceptance_details (agreement_id, text_sha256, client_entity_name, client_address, client_npi_tin, client_signature, signer_email, authority_confirmed)
    select id, '91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0', 'Synthetic Fixture', '1 Synthetic Way', '123456789', '/s/ Synthetic Fixture', 'fixture@ci-test.invalid', true from a;
  insert into files (org_id, storage_path, original_name, status) values (v_org, 'zztest/old1.csv', 'zztest_roster.csv', 'parsed') returning id into v_old1;
  insert into files (org_id, storage_path, original_name, status) values (v_org, 'zztest/old2.csv', 'zztest_roster.csv', 'parsed') returning id into v_old2;
  insert into files (org_id, storage_path, original_name, status) values (v_org, 'zztest/new.csv', 'zztest_roster.csv', 'parsed') returning id into v_new;
  insert into files (org_id, storage_path, original_name, status, error) values (v_org, 'zztest/bad.csv', 'zztest_roster.csv', 'parsed', '{"error_count": 3}') returning id into v_bad;
  -- A1. Replacement with row errors is refused and nothing is removed
  ok := false; begin perform replace_uploaded_files(v_bad, array[v_old1]); exception when others then ok := true; end;
  if not ok or not exists (select 1 from files where id = v_old1) then raise exception 'FAIL A1 bad replacement accepted'; end if;
  -- A2. A failure part-way (second old id invalid) leaves the first old file in place
  ok := false; begin perform replace_uploaded_files(v_new, array[v_old1, gen_random_uuid()]); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL A2 invalid id accepted'; end if;
  if not exists (select 1 from files where id = v_old1) then raise exception 'FAIL A2 half-applied: first old file removed'; end if;
  -- A3. Valid replace removes every old file in one step and logs it
  p := replace_uploaded_files(v_new, array[v_old1, v_old2]);
  select count(*) into n from files where id in (v_old1, v_old2);
  if n <> 0 or cardinality(p) <> 2 or not exists (select 1 from files where id = v_new) then raise exception 'FAIL A3 % %', n, p; end if;
  if not exists (select 1 from audit_log where entity_id = v_new and action = 'upload_replaced') then raise exception 'FAIL A3 not logged'; end if;
  -- E1. Export has the same rows as the Appeals screen (includes not-started appeals)
  select count(*) into n from appeal_status_export(v_org);
  if n <> (select count(*) from appeal_workbench(v_org)) then raise exception 'FAIL E1 export % vs screen %', n, (select count(*) from appeal_workbench(v_org)); end if;
  if not exists (select 1 from appeal_status_export(v_org) where status = 'not_started') and exists (select 1 from appeal_workbench(v_org) where status = 'not_started')
    then raise exception 'FAIL E1 not-started missing'; end if;
  raise exception 'ROLLBACK_OK export rows %', n;
end $$;
