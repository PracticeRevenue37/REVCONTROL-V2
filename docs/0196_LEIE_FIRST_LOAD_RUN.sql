-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 196 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1797337892601 THEN RAISE EXCEPTION 'STOP: apply 0195 first (196 journal rows)'; END IF;
END $journal$;

-- 0196: LEIE first load into an empty list uses the last recorded count for the 5% check; nothing else changes.
DO $preflight$ BEGIN
  IF md5(pg_get_functiondef('public.leie_activate(text,integer)'::regprocedure)) IS DISTINCT FROM '5c32246584114a5b27eb967679bb672c' THEN RAISE EXCEPTION 'STOP: leie_activate baseline changed'; END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public.leie_activate(p_version text, p_total integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_staged integer; v_rows integer; v_current integer;
  v_added integer; v_removed integer; v_base integer;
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
  -- First load into an empty list (new database): compare with the last recorded good count instead.
  v_base := CASE WHEN v_current>0 THEN v_current
    ELSE (SELECT row_count FROM public.ref_datasets WHERE dataset='leie') END;
  IF coalesce(v_base,0)<=0 OR abs(v_rows-v_base)::numeric > v_base::numeric * 0.05 THEN
    RAISE EXCEPTION 'LEIE_COUNT_OUT_OF_RANGE';
  END IF;
  -- Same full person-record identity as exclusion screening (version excluded).
  -- Same 9-column null-safe identity as before; EXCEPT hashes/sorts once instead of an 80k x 80k nested loop.
  -- Exact while ref_leie has no duplicate 9-column rows (verified 0 on 13 Nov; it is always loaded via DISTINCT ON).
  SELECT count(*) INTO v_added FROM (
    (SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date)
        last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state
        FROM public.ref_leie_staging
        WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'
        ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST)
    EXCEPT
    (SELECT last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state FROM public.ref_leie)
  ) x;
  SELECT count(*) INTO v_removed FROM (
    (SELECT last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state FROM public.ref_leie)
    EXCEPT
    (SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date)
        last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state
        FROM public.ref_leie_staging
        WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'
        ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST)
  ) x;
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
END $function$;
ALTER FUNCTION public.leie_activate(text,integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.leie_activate(text,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.leie_activate(text,integer) TO service_role;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('0814ac59e11e26fc9311258a6818b2416901e813e5ca8e28c669d3f887ce83ce', 1797424292601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM '0814ac59e11e26fc9311258a6818b2416901e813e5ca8e28c669d3f887ce83ce' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 197 THEN RAISE EXCEPTION 'STOP: 0196 must be the latest migration'; END IF;
  IF md5(pg_get_functiondef('public.leie_activate(text,integer)'::regprocedure)) IS DISTINCT FROM '1bb2578fc364c8ded08d8f1d9c58ffd3' THEN RAISE EXCEPTION 'STOP: leie_activate changed after 0196'; END IF;
END $undo_guard$;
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
  -- Same 9-column null-safe identity as before; EXCEPT hashes/sorts once instead of an 80k x 80k nested loop.
  -- Exact while ref_leie has no duplicate 9-column rows (verified 0 on 13 Nov; it is always loaded via DISTINCT ON).
  SELECT count(*) INTO v_added FROM (
    (SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date)
        last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state
        FROM public.ref_leie_staging
        WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'
        ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST)
    EXCEPT
    (SELECT last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state FROM public.ref_leie)
  ) x;
  SELECT count(*) INTO v_removed FROM (
    (SELECT last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state FROM public.ref_leie)
    EXCEPT
    (SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date)
        last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state
        FROM public.ref_leie_staging
        WHERE version=p_version OR left(version,length(p_version)+1)=p_version || '#'
        ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST)
  ) x;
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
END $function$;
ALTER FUNCTION public.leie_activate(text,integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.leie_activate(text,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.leie_activate(text,integer) TO service_role;
DELETE FROM drizzle.__drizzle_migrations WHERE hash='0814ac59e11e26fc9311258a6818b2416901e813e5ca8e28c669d3f887ce83ce' AND created_at=1797424292601;
COMMIT;
*/
