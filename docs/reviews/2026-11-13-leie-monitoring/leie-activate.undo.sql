-- REVIEW ONLY / NOT APPLIED. Exact live leie_activate captured 13 Nov 2026 08:45 UTC. ACL: postgres, service_role EXECUTE only (preserved by CREATE OR REPLACE).
CREATE OR REPLACE FUNCTION public.leie_activate(p_version text, p_total integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_staged integer; v_rows integer; v_current integer;
  v_added integer; v_removed integer;
BEGIN
  -- Prevent another writer changing the compared lists before the atomic swap.
  LOCK TABLE public.ref_leie, public.ref_leie_staging IN SHARE ROW EXCLUSIVE MODE;
  SELECT count(*) INTO v_staged FROM public.ref_leie_staging
    WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#';
  IF v_staged<>p_total THEN
    RAISE EXCEPTION 'LEIE_INCOMPLETE % of %',v_staged,p_total;
  END IF;
  IF EXISTS (SELECT 1 FROM public.ref_leie_staging
      WHERE (version=p_version OR left(version,length(p_version)+1)=p_version || '#')
        AND (nullif(btrim(last_name),'') IS NULL OR excl_date IS NULL)) THEN
    RAISE EXCEPTION 'LEIE_ROW_INVALID';
  END IF;
  SELECT count(*) INTO v_rows FROM (
    SELECT DISTINCT last_name,first_name,mid_name,dob,npi,excl_date
      FROM public.ref_leie_staging
      WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'
  ) people;
  SELECT count(*) INTO v_current FROM public.ref_leie;
  -- Inclusive 5% against the current list; 80,583 permits 76,554..84,612.
  IF v_current=0 OR abs(v_rows-v_current)::numeric > v_current::numeric * 0.05 THEN
    RAISE EXCEPTION 'LEIE_COUNT_OUT_OF_RANGE';
  END IF;
  -- Same full person-record identity as exclusion screening (version excluded).
  SELECT count(*) INTO v_added FROM (
    SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date)
      last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state
      FROM public.ref_leie_staging
      WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'
      ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST
  ) s WHERE NOT EXISTS (
    SELECT 1 FROM public.ref_leie a WHERE
      ROW(a.last_name,a.first_name,a.mid_name,a.npi,a.dob,a.excl_type,a.excl_date,a.reinstate_date,a.state)
      IS NOT DISTINCT FROM
      ROW(s.last_name,s.first_name,s.mid_name,s.npi,s.dob,s.excl_type,s.excl_date,s.reinstate_date,s.state)
  );
  SELECT count(*) INTO v_removed FROM public.ref_leie a WHERE NOT EXISTS (
    SELECT 1 FROM (
      SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date)
        last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state
        FROM public.ref_leie_staging
        WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'
        ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST
    ) s WHERE
      ROW(a.last_name,a.first_name,a.mid_name,a.npi,a.dob,a.excl_type,a.excl_date,a.reinstate_date,a.state)
      IS NOT DISTINCT FROM
      ROW(s.last_name,s.first_name,s.mid_name,s.npi,s.dob,s.excl_type,s.excl_date,s.reinstate_date,s.state)
  );
  INSERT INTO public.audit_log(action,entity,entity_id)
    VALUES('leie_activation_counts:' || jsonb_build_object(
      'previous_rows',v_current,'person_rows',v_rows,'added_rows',v_added,'removed_rows',v_removed)::text,
      'ref_reload_runs', (SELECT id FROM public.ref_reload_runs
        WHERE dataset='leie' AND version=p_version AND status='running'
        ORDER BY started_at DESC LIMIT 1));
  DELETE FROM public.ref_leie WHERE true;
  INSERT INTO public.ref_leie(last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state,version)
    SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date)
      last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state,p_version
      FROM public.ref_leie_staging
      WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'
      ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST;
  GET DIAGNOSTICS v_rows=ROW_COUNT;
  DELETE FROM public.ref_leie_staging WHERE true;
  UPDATE public.ref_datasets SET version=p_version,row_count=v_rows,loaded_at=now(),status='ok',error=NULL,
    pending_version=NULL,pending_offset=NULL,pending_total=NULL WHERE dataset='leie';
  UPDATE public.ref_reload_runs SET status='ok',row_count=v_rows,finished_at=now(),lease_until=NULL
    WHERE dataset='leie' AND version=p_version AND status='running';
  RETURN v_rows;
END $function$

;
