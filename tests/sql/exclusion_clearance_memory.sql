-- Rollback-only: a remembered "different person" clearance applies only to the same person + same exclusion record.
begin;
create temp table t as select * from exclusion_checks where result='possible_match' and matched_record is not null order by checked_at desc limit 1;
insert into exclusion_clearances(org_id,subject_type,subject_id,source,person_hash,record_hash,cleared_by)
 select org_id,subject_type,subject_id,source,exclusion_person_hash(subject_name,subject_npi),md5(matched_record::text),(select id from profiles limit 1) from t;
do $$ declare d text; begin
  insert into exclusion_checks(run_id,org_id,subject_type,subject_id,subject_name,subject_npi,source,result,matched_record,data_version)
   select run_id,org_id,subject_type,subject_id,subject_name,subject_npi,source,result,matched_record,data_version from t returning review_decision into d;
  if d is distinct from 'cleared' then raise exception 'same record should be cleared'; end if;
  insert into exclusion_checks(run_id,org_id,subject_type,subject_id,subject_name,subject_npi,source,result,matched_record,data_version)
   select run_id,org_id,subject_type,subject_id,subject_name,subject_npi,source,result,matched_record||'{"excl_date":"2099-01-01"}',data_version from t returning review_decision into d;
  if d is not null then raise exception 'changed record must ask again'; end if;
  insert into exclusion_checks(run_id,org_id,subject_type,subject_id,subject_name,subject_npi,source,result,matched_record,data_version)
   select run_id,org_id,subject_type,subject_id,subject_name||'x',subject_npi,source,result,matched_record,data_version from t returning review_decision into d;
  if d is not null then raise exception 'different person must ask again'; end if;
  raise notice 'exclusion clearance memory: PASS';
end $$;
rollback;
