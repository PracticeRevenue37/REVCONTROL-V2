-- Reverse confirmed match + cancel chart-review request, on Summit TEST with a synthetic person and a synthetic Tier 2 row.
-- Never touches Maria Gonzalez or run 2e95da86. Always rolled back (ends with ROLLBACK_OK).
do $$
declare v_org uuid := '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'; v_run uuid := 'a23b2346-c723-49d8-9dce-9e23a576b8a2';
  v_admin uuid := '5e1caa06-51ba-4a08-bc51-df83083b56d4'; v_member uuid := '8b1991fb-2b32-46c8-9f74-55c156ae1f8a';
  v_sess uuid := gen_random_uuid(); v_chk uuid; v_t2 uuid; v_staff uuid := gen_random_uuid(); x record; n int; ok boolean; v_asess uuid;
  v_rec jsonb := '{"npi": null, "first_name": "ZZTEST", "last_name": "REVERSAL", "state": "MA"}';
begin
  insert into exclusion_checks (run_id, org_id, subject_type, subject_id, source, result, matched_record, data_version, subject_name)
  values (v_run, v_org, 'staff', v_staff, 'LEIE', 'possible_match', v_rec, 'synthetic', 'Zztest Reversal') returning id into v_chk;
  -- An admin without a fresh two-step proof
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated', 'session_id', v_sess, 'aal', 'aal2')::text, true);
  insert into auth.sessions (id, user_id, created_at, updated_at) values (v_sess, v_admin, now(), now());
  v_asess := v_sess;
  perform admin_review_exclusion(v_chk, 'confirmed', 'synthetic stray confirm');
  -- R1. Two-step verification required
  ok := false; begin perform admin_reverse_exclusion_confirmation(v_chk, 'different DOB'); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL R1 reversal ran without two-step verification'; end if;
  insert into security_session_proofs (session_id, user_id, verified_at) values (v_sess, v_admin, now());
  -- R2. Note required
  ok := false; begin perform admin_reverse_exclusion_confirmation(v_chk, '  '); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL R2 blank note accepted'; end if;
  -- R3. Reverse: cleared, history kept, remembered, logged
  perform admin_reverse_exclusion_confirmation(v_chk, 'Different DOB and state');
  select * into x from exclusion_checks where id = v_chk;
  if x.review_decision <> 'cleared' or x.review_note <> 'Different DOB and state' or x.result <> 'possible_match' then raise exception 'FAIL R3 row: % % %', x.review_decision, x.review_note, x.result; end if;
  if x.review_history->0->>'decision' <> 'confirmed' or x.review_history->0->>'note' <> 'synthetic stray confirm' then raise exception 'FAIL R3 history: %', x.review_history; end if;
  select count(*) into n from exclusion_clearances where check_id = v_chk and org_id = v_org and subject_id = v_staff and source = 'LEIE' and record_hash = md5(v_rec::text);
  if n <> 1 then raise exception 'FAIL R3 clearance count %', n; end if;
  select count(*) into n from audit_log where entity_id = v_chk and action = 'exclusion_confirmation_reversed' and actor_id = v_admin;
  if n <> 1 then raise exception 'FAIL R3 reversal log %', n; end if;
  select count(*) into n from audit_log where entity_id = v_chk and action = 'exclusion_confirmed';
  if n <> 1 then raise exception 'FAIL R4 original confirmed entry missing'; end if;
  -- R5. Cannot reverse twice
  ok := false; begin perform admin_reverse_exclusion_confirmation(v_chk, 'again'); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL R5 reversed a non-confirmed row'; end if;
  -- R6. Next audit: same person + list entry is auto-cleared
  insert into exclusion_checks (run_id, org_id, subject_type, subject_id, source, result, matched_record, data_version, subject_name)
  values (v_run, v_org, 'staff', v_staff, 'LEIE', 'possible_match', v_rec, 'synthetic', 'Zztest Reversal') returning * into x;
  if x.review_decision is distinct from 'cleared' then raise exception 'FAIL R6 not remembered'; end if;

  -- Tier 2 cancel on a synthetic request
  insert into audit_runs (org_id, tier, status, period_start, period_end, source_run_id) values (v_org, 2, 'awaiting_notes', current_date - 30, current_date, v_run) returning id into v_t2;
  ok := false; begin perform admin_cancel_tier2_request(v_t2, ''); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL C1 blank reason accepted'; end if;
  perform admin_cancel_tier2_request(v_t2, 'Started by mistake');
  select * into x from audit_runs where id = v_t2;
  if x.status::text <> 'cancelled' or x.cancel_reason is not null or x.cancelled_by <> v_admin then raise exception 'FAIL C2 % %', x.status, x.cancel_reason; end if;
  if (select reason from tier2_cancel_reasons where run_id = v_t2) is distinct from 'Started by mistake' then raise exception 'FAIL C2b reason not stored admin-only'; end if;
  select count(*) into n from audit_log where entity_id = v_t2 and action = 'tier2_request_cancelled' and actor_id = v_admin;
  if n <> 1 then raise exception 'FAIL C3 log %', n; end if;
  ok := false; begin perform admin_cancel_tier2_request(v_t2, 'again'); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL C4 cancelled a request not waiting for notes'; end if;
  ok := false; begin perform admin_cancel_tier2_request(v_run, 'tier 1'); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL C5 cancelled a Tier 1 audit'; end if;
  -- Practice user is refused both actions even with a proof
  update audit_runs set status = 'awaiting_notes' where id = v_t2;
  insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), v_member, now(), now()) returning id into v_sess;
  insert into security_session_proofs (session_id, user_id, verified_at) values (v_sess, v_member, now());
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_member, 'role', 'authenticated', 'session_id', v_sess, 'aal', 'aal2')::text, true);
  ok := false; begin perform admin_cancel_tier2_request(v_t2, 'not admin'); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL C6 practice user cancelled'; end if;
  ok := false; begin perform admin_reverse_exclusion_confirmation(v_chk, 'not admin'); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL R7 practice user reversed'; end if;
  -- C7. Practice user cannot read the cancel reason through the database (RLS as the authenticated role)
  execute 'set local role authenticated';
  select count(*) into n from tier2_cancel_reasons where run_id = v_t2;
  execute 'reset role';
  if n <> 0 then raise exception 'FAIL C7 practice user read cancel reason'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated', 'session_id', v_asess, 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from tier2_cancel_reasons where run_id = v_t2;
  execute 'reset role';
  if n <> 1 then raise exception 'FAIL C8 admin cannot read cancel reason'; end if;
  raise exception 'ROLLBACK_OK all 15 reversal/cancel checks passed';
end $$;
