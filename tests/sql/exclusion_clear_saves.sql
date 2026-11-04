-- "Clear (different person)" saves with a note and is refused (P0001, note message) without one.
-- Summit TEST, synthetic person only. Always rolled back (ends with ROLLBACK_OK).
do $$
declare v_org uuid := '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'; v_run uuid := 'a23b2346-c723-49d8-9dce-9e23a576b8a2';
  v_admin uuid := '5e1caa06-51ba-4a08-bc51-df83083b56d4'; v_sess uuid := gen_random_uuid(); v_chk uuid; msg text; x record; n int;
  v_rec jsonb := '{"npi": null, "first_name": "ZZTEST", "last_name": "CLEARSAVE", "state": "MA"}';
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated', 'session_id', v_sess, 'aal', 'aal2')::text, true);
  insert into auth.sessions (id, user_id, created_at, updated_at) values (v_sess, v_admin, now(), now());
  insert into exclusion_checks (run_id, org_id, subject_type, subject_id, source, result, matched_record, data_version, subject_name)
  values (v_run, v_org, 'staff', gen_random_uuid(), 'SAM', 'possible_match', v_rec, 'synthetic', 'Zztest Clearsave') returning id into v_chk;
  -- C1. Blank note: refused with the note message (what happened at 16:40:18-22)
  begin perform admin_review_exclusion(v_chk, 'cleared', ''); msg := null; exception when others then msg := sqlerrm; end;
  if msg is null or msg not like 'Please record how you verified%' then raise exception 'FAIL C1 got %', msg; end if;
  -- C2. With a note: saved as cleared, remembered, logged
  perform admin_review_exclusion(v_chk, 'cleared', 'DOB and state differ');
  select * into x from exclusion_checks where id = v_chk;
  if x.review_decision <> 'cleared' or x.result <> 'possible_match' then raise exception 'FAIL C2 % %', x.review_decision, x.result; end if;
  select count(*) into n from exclusion_clearances where check_id = v_chk;
  if n <> 1 then raise exception 'FAIL C2 clearance %', n; end if;
  if not exists (select 1 from audit_log where entity_id = v_chk and action = 'exclusion_cleared') then raise exception 'FAIL C2 log'; end if;
  raise exception 'ROLLBACK_OK';
end $$;
