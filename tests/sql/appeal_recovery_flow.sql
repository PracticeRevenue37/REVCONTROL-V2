-- Appeals -> Recovery steps on Summit TEST synthetic data. Always rolled back (ends with ROLLBACK_OK).
do $$
declare v_org uuid := '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'; v_line uuid := 'f2cbd77d-0848-4b49-9390-11056198d46d';
  v_den uuid := '64fc46a4-440d-4637-9649-8e49747d159f'; v_app uuid; cl uuid; st text; rec numeric; n int; ok boolean;
  procedure_note text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub','8b1991fb-2b32-46c8-9f74-55c156ae1f8a','role','authenticated')::text, true);
  select claim_line_id into cl from denials where id = v_den;
  insert into appeals (org_id, denial_id, letter_category, status, letter_text, attachments)
  values (v_org, v_den, 'medical_necessity', 'draft', 'Synthetic test letter', '[]') returning id into v_app;
  perform appeal_set_status(v_app, 'sent', current_date, null);
  perform appeal_set_status(v_app, 'pending', current_date, null);
  -- 1. Won -> Won – awaiting payment
  perform appeal_set_status(v_app, 'won', current_date, 200);
  select status into st from recovery_ledger where id = v_line;
  if st <> 'won_awaiting_payment' then raise exception 'FAIL won: %', st; end if;
  -- 2. Manual Recovered blocked
  ok := false; begin perform recovery_set_status(v_line, 'recovered', 200, current_date); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL manual recovered was allowed'; end if;
  -- 3. Partial 835 payment keeps awaiting with amount (screen shows Partly recovered $X of $Y)
  update remits set paid = 50, check_date = current_date, check_number = 'EFT-T1' where claim_line_id = cl;
  select status, recovered_amount into st, rec from recovery_ledger where id = v_line;
  if st <> 'won_awaiting_payment' or rec <> 50 then raise exception 'FAIL partial: % %', st, rec; end if;
  -- 4. Reopen -> In progress
  perform appeal_set_status(v_app, 'pending', current_date, null);
  select status into st from recovery_ledger where id = v_line;
  if st <> 'in_progress' then raise exception 'FAIL reopen: %', st; end if;
  -- 5. Won again, full 835 -> Recovered
  perform appeal_set_status(v_app, 'won', current_date, 200);
  update remits set paid = 200, check_date = current_date, check_number = 'EFT-T2' where claim_line_id = cl;
  select status, recovered_amount into st, rec from recovery_ledger where id = v_line;
  if st <> 'recovered' or rec <> 200 then raise exception 'FAIL 835: % %', st, rec; end if;
  -- 6. Lost + cancel -> unchanged (no write-off call)
  update recovery_ledger set status = 'identified', recovered_amount = null, recovered_at = null, evidence = null where id = v_line;
  perform appeal_set_status(v_app, 'pending', current_date, null);
  perform appeal_set_status(v_app, 'lost', current_date, 0);
  select status into st from recovery_ledger where id = v_line;
  if st <> 'identified' then raise exception 'FAIL lost+cancel: %', st; end if;
  -- 7. Lost + confirm -> Written off
  n := appeal_write_off_recovery(v_app);
  select status into st from recovery_ledger where id = v_line;
  if n <> 1 or st <> 'written_off' then raise exception 'FAIL lost+confirm: % %', n, st; end if;
  raise exception 'ROLLBACK_OK all 7 appeal-recovery checks passed';
end $$;
