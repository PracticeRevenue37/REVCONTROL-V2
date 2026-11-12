CREATE OR REPLACE FUNCTION public.leie_activate(p_version text, p_total integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE v_staged integer; v_rows integer; BEGIN SELECT count(*) INTO v_staged FROM ref_leie_staging WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'; IF v_staged<>p_total THEN RAISE EXCEPTION 'LEIE_INCOMPLETE % of %',v_staged,p_total; END IF; DELETE FROM ref_leie WHERE true; INSERT INTO ref_leie(last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state,version) SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date) last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state,p_version FROM ref_leie_staging WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#' ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST; GET DIAGNOSTICS v_rows=ROW_COUNT; DELETE FROM ref_leie_staging WHERE true; UPDATE ref_datasets SET version=p_version,row_count=v_rows,loaded_at=now(),status='ok',error=NULL,pending_version=NULL,pending_offset=NULL,pending_total=NULL WHERE dataset='leie'; UPDATE ref_reload_runs SET status='ok',row_count=v_rows,finished_at=now(),lease_until=NULL WHERE dataset='leie' AND version=p_version AND status='running'; RETURN v_rows; END $function$

;
