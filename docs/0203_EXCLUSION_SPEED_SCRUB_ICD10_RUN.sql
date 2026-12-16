-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 203 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1797942692601 THEN RAISE EXCEPTION 'STOP: apply 0202 first (203 journal rows)'; END IF;
END $journal$;

-- 0203: exclusion lookups use indexed predicates; the scrubber's ICD-10 check reads the effective-dated release tables.
-- Same candidates and results: the LEIE and SAM lookup is split into two index-friendly arms with the same filters and order.
-- Scrubber: the ICD-10 billable check reads ref_icd10_releases / ref_icd10_release_codes by date of service, as engine_icd10 does.
-- The legacy ref_icd10 table is not changed. No grants change. No findings, review flow, report or audit math change.
DO $preflight$ BEGIN
  IF to_regclass('public.ref_leie') IS NULL OR to_regclass('public.ref_sam') IS NULL OR to_regclass('public.ref_icd10_releases') IS NULL OR to_regclass('public.ref_icd10_release_codes') IS NULL THEN RAISE EXCEPTION 'STOP: reference tables missing'; END IF;
  IF to_regprocedure('public.norm_name(text)') IS NULL OR to_regprocedure('public.engine_exclusion(uuid)') IS NULL OR to_regprocedure('public.screen_sam(uuid)') IS NULL OR to_regprocedure('public.scrub_evaluate(uuid,date)') IS NULL THEN RAISE EXCEPTION 'STOP: functions missing'; END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = 'public.norm_name(text)'::regprocedure) <> 'i' THEN RAISE EXCEPTION 'STOP: norm_name is not immutable'; END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.engine_exclusion(uuid)'::regprocedure)) <> 'd4d34f46ddd01502e5d8c664b450b125' THEN RAISE EXCEPTION 'STOP: engine_exclusion body differs from 0007'; END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.screen_sam(uuid)'::regprocedure)) <> '5a3610ddc68fe72b3bab0816f8e2f41e' THEN RAISE EXCEPTION 'STOP: screen_sam body differs from 0048'; END IF;
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname IN ('ref_leie_norm_name_idx', 'ref_leie_npi_idx')) THEN RAISE EXCEPTION 'STOP: 0203 indexes already exist'; END IF;
  IF NOT EXISTS (SELECT 1 FROM ref_icd10_releases WHERE status = 'active' AND row_count >= 10000) THEN RAISE EXCEPTION 'STOP: no active ICD-10 release with a full code set'; END IF;
  IF position('Payer enrollment on service date' IN pg_get_functiondef('public.scrub_evaluate(uuid,date)'::regprocedure)) = 0 THEN RAISE EXCEPTION 'STOP: scrub_evaluate differs from 0058'; END IF;
END $preflight$;

-- 1. Indexes for the per-person lookups (ref_leie has no expression or npi index yet; ref_sam already has both).
CREATE INDEX ref_leie_norm_name_idx ON public.ref_leie (public.norm_name(last_name), public.norm_name(first_name));
CREATE INDEX ref_leie_npi_idx ON public.ref_leie (npi) WHERE npi IS NOT NULL;
ANALYZE public.ref_leie;

-- 2. Exclusion lookups (same candidate set and order key; only the access path changes).
DO $ex_leie$ DECLARE def text; o text := $o$    from ref_leie l
    where (norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
           or (s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'))
      and (l.reinstate_date is null or l.reinstate_date > current_date)
    order by$o$; n text := $n$    from (
      select l.* from ref_leie l
       where s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'
         and (l.reinstate_date is null or l.reinstate_date > current_date)
      union all
      select l.* from ref_leie l
       where norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
         and (l.reinstate_date is null or l.reinstate_date > current_date)
    ) l
    order by$n$; BEGIN
  SELECT pg_get_functiondef('public.engine_exclusion(uuid)'::regprocedure) INTO def;
  def := replace(def, E'\r', ''); o := replace(o, E'\r', ''); n := replace(n, E'\r', '');
  IF (length(def) - length(replace(def, o, ''))) <> length(o) THEN RAISE EXCEPTION 'STOP: engine_exclusion lookup not found exactly once'; END IF;
  EXECUTE replace(def, o, n);
END $ex_leie$;

DO $ex_sam$ DECLARE def text; o text := $o$    from ref_sam l
    where l.version = v_ver
      and (norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
           or (s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'))
      and (l.termination_date is null or l.termination_date > current_date)
    order by$o$; n text := $n$    from (
      select l.* from ref_sam l
       where l.version = v_ver and s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'
         and (l.termination_date is null or l.termination_date > current_date)
      union all
      select l.* from ref_sam l
       where l.version = v_ver and norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
         and (l.termination_date is null or l.termination_date > current_date)
    ) l
    order by$n$; BEGIN
  SELECT pg_get_functiondef('public.screen_sam(uuid)'::regprocedure) INTO def;
  def := replace(def, E'\r', ''); o := replace(o, E'\r', ''); n := replace(n, E'\r', '');
  IF (length(def) - length(replace(def, o, ''))) <> length(o) THEN RAISE EXCEPTION 'STOP: screen_sam lookup not found exactly once'; END IF;
  EXECUTE replace(def, o, n);
END $ex_sam$;

-- 3. Scrubber ICD-10 billable check by date of service (release tables, same billable rule and 10000-code gate as engine_icd10).
DO $scrub_icd$ DECLARE def text; o text := $o$IF(SELECT count(*) FROM ref_icd10)>=10000 THEN FOR r IN SELECT dx FROM unnest(l.icd10) dx WHERE NOT EXISTS(SELECT 1 FROM ref_icd10 i WHERE replace(i.code,'.','')=dx AND coalesce(i.billable,true) AND(i.effective IS NULL OR i.effective<=l.dos) AND(i.deletion IS NULL OR i.deletion>l.dos)) LOOP$o$; n text := $n$IF(SELECT coalesce(max(row_count),0) FROM ref_icd10_releases WHERE status='active')>=10000 THEN FOR r IN SELECT dx FROM unnest(l.icd10) dx WHERE NOT EXISTS(SELECT 1 FROM ref_icd10_release_codes i JOIN ref_icd10_releases rel ON rel.id=i.release_id WHERE rel.status='active' AND rel.effective_from<=l.dos AND(rel.effective_until IS NULL OR l.dos<rel.effective_until) AND i.code=dx AND coalesce(i.billable,true)) LOOP$n$; BEGIN
  SELECT pg_get_functiondef('public.scrub_evaluate(uuid,date)'::regprocedure) INTO def;
  def := replace(def, E'\r', ''); o := replace(o, E'\r', ''); n := replace(n, E'\r', '');
  IF (length(def) - length(replace(def, o, ''))) <> length(o) THEN RAISE EXCEPTION 'STOP: scrub_evaluate ICD-10 check not found exactly once'; END IF;
  EXECUTE replace(def, o, n);
END $scrub_icd$;


INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('6af06edf4ca16a5df162c41442db4e68e7833b6ff7d779152f50f32563a61852', 1798029092601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM '6af06edf4ca16a5df162c41442db4e68e7833b6ff7d779152f50f32563a61852' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 204 THEN RAISE EXCEPTION 'STOP: 0203 must be the latest migration'; END IF;
END $undo_guard$;
DO $u_ex_leie$ DECLARE def text; o text := $o$    from (
      select l.* from ref_leie l
       where s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'
         and (l.reinstate_date is null or l.reinstate_date > current_date)
      union all
      select l.* from ref_leie l
       where norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
         and (l.reinstate_date is null or l.reinstate_date > current_date)
    ) l
    order by$o$; n text := $n$    from ref_leie l
    where (norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
           or (s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'))
      and (l.reinstate_date is null or l.reinstate_date > current_date)
    order by$n$; BEGIN
  SELECT pg_get_functiondef('public.engine_exclusion(uuid)'::regprocedure) INTO def;
  def := replace(def, E'\r', ''); o := replace(o, E'\r', ''); n := replace(n, E'\r', '');
  IF (length(def) - length(replace(def, o, ''))) <> length(o) THEN RAISE EXCEPTION 'STOP: undo: engine_exclusion lookup not 0203'; END IF;
  EXECUTE replace(def, o, n);
END $u_ex_leie$;
DO $u_ex_sam$ DECLARE def text; o text := $o$    from (
      select l.* from ref_sam l
       where l.version = v_ver and s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'
         and (l.termination_date is null or l.termination_date > current_date)
      union all
      select l.* from ref_sam l
       where l.version = v_ver and norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
         and (l.termination_date is null or l.termination_date > current_date)
    ) l
    order by$o$; n text := $n$    from ref_sam l
    where l.version = v_ver
      and (norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
           or (s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'))
      and (l.termination_date is null or l.termination_date > current_date)
    order by$n$; BEGIN
  SELECT pg_get_functiondef('public.screen_sam(uuid)'::regprocedure) INTO def;
  def := replace(def, E'\r', ''); o := replace(o, E'\r', ''); n := replace(n, E'\r', '');
  IF (length(def) - length(replace(def, o, ''))) <> length(o) THEN RAISE EXCEPTION 'STOP: undo: screen_sam lookup not 0203'; END IF;
  EXECUTE replace(def, o, n);
END $u_ex_sam$;
DO $u_scrub$ DECLARE def text; o text := $o$IF(SELECT coalesce(max(row_count),0) FROM ref_icd10_releases WHERE status='active')>=10000 THEN FOR r IN SELECT dx FROM unnest(l.icd10) dx WHERE NOT EXISTS(SELECT 1 FROM ref_icd10_release_codes i JOIN ref_icd10_releases rel ON rel.id=i.release_id WHERE rel.status='active' AND rel.effective_from<=l.dos AND(rel.effective_until IS NULL OR l.dos<rel.effective_until) AND i.code=dx AND coalesce(i.billable,true)) LOOP$o$; n text := $n$IF(SELECT count(*) FROM ref_icd10)>=10000 THEN FOR r IN SELECT dx FROM unnest(l.icd10) dx WHERE NOT EXISTS(SELECT 1 FROM ref_icd10 i WHERE replace(i.code,'.','')=dx AND coalesce(i.billable,true) AND(i.effective IS NULL OR i.effective<=l.dos) AND(i.deletion IS NULL OR i.deletion>l.dos)) LOOP$n$; BEGIN
  SELECT pg_get_functiondef('public.scrub_evaluate(uuid,date)'::regprocedure) INTO def;
  def := replace(def, E'\r', ''); o := replace(o, E'\r', ''); n := replace(n, E'\r', '');
  IF (length(def) - length(replace(def, o, ''))) <> length(o) THEN RAISE EXCEPTION 'STOP: undo: scrub ICD-10 check not 0203'; END IF;
  EXECUTE replace(def, o, n);
END $u_scrub$;
DROP INDEX public.ref_leie_npi_idx;
DROP INDEX public.ref_leie_norm_name_idx;
DELETE FROM drizzle.__drizzle_migrations WHERE hash='6af06edf4ca16a5df162c41442db4e68e7833b6ff7d779152f50f32563a61852' AND created_at=1798029092601;
COMMIT;
*/
