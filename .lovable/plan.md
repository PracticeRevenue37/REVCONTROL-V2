# REVLENS — database-review fixes, 11 November 2026

## Approval boundary

This is **plan and SQL review only**. No SQL, credentials, hostname settings, feature switches, email sending, audit run or publication will change before your approval. Real uploads are confirmed OFF. A completed fresh **full backup with actual UTC time** is required before any database change. Prior held packages stay held.

## Seven fixes

1. **Cron credentials:** monthly job is managed and its handler accepts the managed credential; `call_app_job` uses a different private database token. Resolve a supported conversion to the requested private-config lookup before rotation; do not edit managed schedule commands through SQL or expose tokens. Coordinate both rotations with every caller/handler, then prove old credentials fail. Restoring leaked tokens is not an undo.
2. **Signed BAA copies:** fix the missing path write and swallowed storage failure. Store the exact signed agreement PDF privately; email its stored bytes to the signer through the existing bounded worker. Failed attachment means retry, never a success email without PDF. Existing signed BAA repair is a separately reviewed, idempotent backfill, not another signature.
3. **Turnstile:** confirm exact live/preview/project hostnames on the actual Cloudflare widget, then add only this app’s hosts. An accessible Cloudflare connection is not available yet. Keep verification enabled. Current app timings: script15s, verification10s, CAPTCHA probe8s/5min cache, one retry after1s; widget challenge timeout uses provider default. Preview currently uses official test keys and is not live widget validation.
4. **One view event:** reproduce the older duplicate path, then switch to one server-verified logging function using a per-page-visit ID. Retried or concurrent calls write one receipt/event; a new genuine visit logs again. Resolve organization from report; keep tenant/published/hold checks. Preserve historical hash-chain rows, history-view and download events.
5. **Query speed:** aggregate expected allowances once per payer/code and payer in Appeals while retaining identical formulas. Explicitly materialize shared data-quality scans. Do not raise timeouts or alter audit calculators. Synthetic before/after equality and query plans/performance are required.
6. **Partial runs:** separately commit the enum addition, then install completion/release guards and update status types/pages. A failed check must never be labelled complete or automatically published. Existing queue terminal failures stay failed; successful findings/math are untouched. Three historical complete runs with failed engines need a separately reviewed correction; no automatic report changes.
7. **Enterprise:** no Enterprise OFF switch exists today, so do not claim it is already OFF. Complete server/RPC/API gating with default OFF, retain summary-only tenant authorization and safe unbranded report/email fallback. Reproduce retained400 errors synthetically; keep OFF until acceptance passes. Full flag SQL waits complete boundary/writer inventory.

## SQL and undo register

Full review package: `docs/reviews/2026-11-11-database/README.md`.

| Order | Database proposal | Review SQL and undo |
|---|---|---|
| 01 | Cron lookup/schedule and both rotations | `01_cron_rotation.review.md` — blocked supported conversion; no unsafe executable schedule SQL |
| 02 | BAA PDF-record helper + signer-email trigger | `02_baa_copy.proposed.sql` / `02_baa_copy.undo.review.sql` |
| 03 | Appeals and data-quality performance-only functions | `03_query_performance.proposed.sql` / `03_query_performance.undo.review.sql` |
| 04 | Report-view receipts with deny-by-default RLS + authorized logger | `04_report_view_once.proposed.sql` / `04_report_view_once.undo.review.sql` |
| 05 | Partial enum value | `05_partial_status_enum.proposed.sql` — separate commit; rollback leaves unused enum label |
| 06 | Partial completion guard + release hold | `06_partial_status_guard.proposed.sql` / `06_partial_status_guard.undo.review.sql` |
| 07 | Enterprise OFF flag and full boundary gating | `07_enterprise_off.review.md` — complete SQL still blocked, not apply-ready |

These are review-set numbers, not applied migration numbers. Current mirror ends0138; final numbering follows the actual apply order. Every set gets a fresh application-time definition/ACL snapshot and independent transaction. Stop on first failed check. No migration created/applied now; no customer-email replay or historical run UPDATE hidden in the proposals.

## Files and technical scope

- Cron: `call_app_job`, `cron_token_ok`, `app_private.cron_config`, managed monthly schedule/handler; supported secure rotation required.
- BAA: `/app/baa`, Baa page, baa-download/send-email/email-delivery services; existing `baa_agreements.pdf_path`, email outbox/trigger; new service-only record function.
- Report views: `/app/audits/$runId/report`, Report page and all report-view callers; new `report_view_receipts` and `log_report_view_once`; retain old log rows.
- Speed: `appeal_workbench`, `data_quality_issues`, `data_quality_report`; unchanged tenant/PHI rules and output contracts.
- Status: `run_status`, `audit_runs`, failed engine/job metadata, hold/publication guard, shared types and every admin/practice status reader.
- Enterprise: existing handler, direct RPCs/API/webhook paths, menus and shared brand reads; no membership/RLS widening.
- Extend existing tests and `tests/sql/role_isolation_matrix.sql`; no new framework or changes to the13 audit checks, dollars, Summit golden, themes or existing RLS.

## Tests and limitations

Use isolated synthetic data; no live test copies. Test both credential rotations; exact BAA attachment/path and failed-send retries; concurrent view idempotency; NULL-edge Appeals and data-quality equality; 100k-line query plans/time; failed-engine partial/held release versus healthy complete; Enterprise OFF/direct-call/cross-tenant denial with branding fallback. Then all suites, changed-file lint and status screens at390/1024/1440 in light/dark.

Read-only evidence confirms1 missing BAA path,3 complete runs with failed engines and17 retained110200 events. Older exact duplicate/timeout windows are not retained. Successful statement statistics do not prove timed-out calls fixed. No implementation tests ran; PDFs/customer emails, deployed host configuration and genuine signed-in flows remain unverified. **Nothing will be published under this approval.**

## Full proposed SQL and review-time undo

These drafts are not applied. Cron/Enterprise have no apply-ready SQL yet; see the blockers above.

### 02_baa_copy.proposed.sql

```sql
-- PROPOSED ONLY; one migration transaction, no agreement content or mail sent by this SQL.
-- Worker stores the PDF first, commits this path, then sends the same bytes to the signer.
CREATE OR REPLACE FUNCTION public.baa_record_pdf(p_agreement uuid, p_path text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE a public.baa_agreements;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO a FROM public.baa_agreements WHERE id = p_agreement FOR UPDATE;
  IF a.id IS NULL OR a.signed_at IS NULL OR
     p_path IS DISTINCT FROM a.org_id::text || '/baa/' || a.id::text || '.pdf' THEN
    RAISE EXCEPTION 'Invalid agreement PDF path' USING ERRCODE = '22023';
  END IF;
  IF a.pdf_path IS NOT DISTINCT FROM p_path THEN RETURN; END IF;
  UPDATE public.baa_agreements SET pdf_path = p_path WHERE id = a.id;
  INSERT INTO public.audit_log(actor_id, org_id, action, entity, entity_id)
  VALUES(a.signer_id, a.org_id, 'store_baa_pdf', 'baa_agreements', a.id);
END $$;
REVOKE ALL ON FUNCTION public.baa_record_pdf(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.baa_record_pdf(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.email_on_baa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE recipient text;
BEGIN
  SELECT email INTO recipient FROM auth.users WHERE id = NEW.signer_id;
  IF recipient IS NULL OR btrim(recipient) = '' THEN
    RAISE EXCEPTION 'Signer email unavailable' USING ERRCODE = '22023';
  END IF;
  PERFORM public.queue_email(NEW.org_id, 'baa_signed',
    jsonb_build_object('path','/app/baa','agreement_id',NEW.id),
    'baa:' || NEW.id, recipient);
  RETURN NEW;
END $$;
-- Existing trigger and table RLS/ACLs retained. Backfill/email replay is a separately approved operation.
```

### 02_baa_copy.undo.review.sql

```sql
-- Compatible worker rollback first; retain PDFs/logs.
CREATE OR REPLACE FUNCTION public.email_on_baa()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.queue_email(new.org_id, 'baa_signed', jsonb_build_object('path', '/app/baa', 'version', new.baa_version,
    'signed_at', new.signed_at, 'signer', new.signer_name), 'baa:' || new.id);
  return new;
end $function$;

REVOKE ALL ON FUNCTION public.baa_record_pdf(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
-- Retain unused helper.
```

### 03_query_performance.proposed.sql

```sql
-- PROPOSED ONLY; synthetic equivalence/performance checks and SQL go required.
CREATE OR REPLACE FUNCTION public.appeal_workbench(p_org uuid)
 RETURNS TABLE(denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[], category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis integer, appeal_deadline date, days_left integer, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date, recovered_amount numeric, attachments jsonb, updated_at timestamp with time zone, standard_estimate numeric, default_rate numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return query
  with g as (select * from appeal_group_rates(p_org) r where r.closed >= v_min),
   allowed_by_code as materialized (
     select c.payer_id, cl.cpt, avg(cl.allowed / nullif(cl.units, 0)) as unit_allowed
     from public.claim_lines cl join public.claims c on c.id = cl.claim_id
     where cl.org_id = p_org and cl.allowed > 0 group by c.payer_id, cl.cpt
   ),
   allowed_by_payer as materialized (
     select c.payer_id, sum(cl.allowed) / nullif(sum(cl.charge), 0) as charge_ratio
     from public.claim_lines cl join public.claims c on c.id = cl.claim_id
     where cl.org_id = p_org and cl.allowed > 0 group by c.payer_id
   ),
  base as (
    select d.id, a.id aid, a.status ast,
      case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end lc,
      coalesce(py.name, 'Unknown payer') pn,
      d.carc dc, d.rarc dr, coalesce(d.category, 'other') cat, coalesce(d.denied_amount, cl.charge) amt,
      round(coalesce(ac.unit_allowed * cl.units, ar.charge_ratio * cl.charge, 0), 2) ex, g.rate gr, g.closed gc, d.appeal_deadline dl,
      c.claim_number cn, cl.cpt cp, a.letter_text is not null hl, coalesce(a.letter_ai, false) la, a.sent_at, a.pending_at, a.closed_at,
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at
    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
     left join allowed_by_code ac on ac.payer_id = d.payer_id and ac.cpt = cl.cpt
     left join allowed_by_payer ar on ar.payer_id = d.payer_id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
          and (d.appeal_deadline is null or d.appeal_deadline >= current_date))))
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl and b.cat <> 'eligibility', b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at,
    case when b.cat = 'timely_filing' then null else round(b.ex * v_over, 2) end, v_over
  from base b order by b.dl nulls last, b.amt desc;
end $function$;

CREATE OR REPLACE FUNCTION public.data_quality_issues(p_org uuid)
 RETURNS TABLE(line_id uuid, issue text, claim_ref text, dos date, code text, detail text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE has_cpt_ref boolean := EXISTS (SELECT 1 FROM ref_mpfs LIMIT 1); has_icd_ref boolean := EXISTS (SELECT 1 FROM ref_icd10 LIMIT 1);
BEGIN
  IF NOT public.dq_can_read(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  WITH l AS MATERIALIZED (
    SELECT cl.id, cl.cpt, cl.icd10, cl.charge, cl.paid, cl.modifiers, cl.units, c.claim_number, c.dos, c.payer_id, c.provider_id, cl.claim_id, c.patient_hash, pr.npi AS rendering_npi
      FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id LEFT JOIN providers pr ON pr.id = c.provider_id AND pr.org_id = c.org_id WHERE c.org_id = p_org
  ), mask AS MATERIALIZED (SELECT l.*, CASE WHEN l.claim_number IS NULL THEN '—' ELSE '••••' || right(l.claim_number, 4) END AS ref FROM l)
  SELECT m.id, 'missing_charge'::text, m.ref, m.dos, m.cpt, 'Billed amount is missing'::text FROM mask m WHERE m.charge IS NULL
  UNION ALL SELECT m.id, 'future_dos', m.ref, m.dos, m.cpt, 'Date of service is in the future' FROM mask m WHERE m.dos > current_date
  UNION ALL SELECT m.id, 'old_dos', m.ref, m.dos, m.cpt, 'Date of service is more than 3 years old' FROM mask m WHERE m.dos < current_date - interval '3 years'
  UNION ALL SELECT m.id, 'nonpositive_charge', m.ref, m.dos, m.cpt, 'Billed amount is zero or negative' FROM mask m WHERE m.charge IS NOT NULL AND m.charge <= 0
  UNION ALL SELECT m.id, 'paid_gt_billed', m.ref, m.dos, m.cpt, 'Paid amount is greater than billed' FROM mask m WHERE m.charge > 0 AND m.paid > m.charge
  UNION ALL SELECT m.id, 'unknown_cpt', m.ref, m.dos, m.cpt, 'CPT/HCPCS code not found in reference tables' FROM mask m
     WHERE has_cpt_ref AND NOT EXISTS (SELECT 1 FROM ref_hcpcs h WHERE h.code = upper(m.cpt)) AND NOT EXISTS (SELECT 1 FROM ref_mpfs f WHERE f.cpt = upper(m.cpt))
  UNION ALL SELECT m.id, 'unknown_icd10', m.ref, m.dos, x.code, 'ICD-10 code not found in reference tables' FROM mask m
     CROSS JOIN LATERAL unnest(m.icd10) AS x(code)
     WHERE has_icd_ref AND x.code IS NOT NULL AND btrim(x.code) <> '' AND NOT EXISTS (SELECT 1 FROM ref_icd10 i WHERE i.code = upper(replace(x.code, '.', '')))
  UNION ALL SELECT d.id, 'duplicate_line', d.ref, d.dos, d.cpt,
    'Same patient, date, code, modifiers and rendering NPI on different claims'
  FROM (
    SELECT n.*,
      dense_rank() OVER (PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi ORDER BY n.claim_number, n.claim_id) AS claim_rank,
      row_number() OVER (PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi, n.claim_id ORDER BY n.id) AS line_rank
    FROM (
      SELECT m.*, ARRAY(SELECT v FROM unnest(coalesce(m.modifiers, '{}'::text[])) u(v) ORDER BY v) AS modifier_key
      FROM mask m
      WHERE nullif(btrim(m.patient_hash), '') IS NOT NULL
        AND nullif(btrim(m.rendering_npi), '') IS NOT NULL
        AND NOT (coalesce(m.modifiers, '{}'::text[]) && ARRAY['76','77'])
    ) n
  ) d WHERE d.claim_rank > 1 AND d.line_rank = 1
  UNION ALL SELECT m.id, 'payer_unconfirmed', m.ref, m.dos, m.cpt, 'Payer name not yet matched to the standard list' FROM mask m
     JOIN payers p ON p.id = m.payer_id WHERE NOT p.standard_confirmed
  UNION ALL SELECT m.id, 'missing_provider', m.ref, m.dos, m.cpt, 'Rendering provider not matched' FROM mask m WHERE m.provider_id IS NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.data_quality_report(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result jsonb; total bigint; flagged bigint; issues jsonb; blocking text[] := '{}'; unmapped bigint; missing_charge bigint;
BEGIN
  IF NOT public.dq_can_read_summary(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  -- Lets the nested line-level call run for summary-only callers (sales); cleared before returning.
  PERFORM set_config('app.dq_summary_org', p_org::text, true);
  SELECT count(*) INTO total FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id WHERE c.org_id = p_org;
  WITH d AS MATERIALIZED (SELECT * FROM public.data_quality_issues(p_org))
  SELECT (SELECT count(DISTINCT line_id) FROM d WHERE issue <> 'payer_unconfirmed'),
         (SELECT count(*) FROM d WHERE issue = 'missing_charge'),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('code', issue, 'count', n) ORDER BY n DESC), '[]'::jsonb)
            FROM (SELECT issue, count(*) n FROM d GROUP BY issue) s)
    INTO flagged, missing_charge, issues;
  SELECT count(*) INTO unmapped FROM files WHERE org_id = p_org AND status = 'needs_mapping';
  IF total = 0 THEN blocking := array_append(blocking, 'no_claim_lines'); END IF;
  IF missing_charge > 0 THEN blocking := array_append(blocking, 'missing_charge'); END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('837P','charge_detail')) THEN
    blocking := array_append(blocking,'missing_claims_file');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('835','payment_detail')) THEN
    blocking := array_append(blocking,'missing_835');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type='ar_aging') THEN
    blocking := array_append(blocking,'missing_ar_aging');
  END IF;
  result := jsonb_build_object('total_lines',total,'passed_lines',total-flagged,
    'score',CASE WHEN total=0 THEN 0 ELSE floor(100.0*(total-flagged)/total)::int END,
    'blocking',cardinality(blocking)>0,'blocking_reasons',to_jsonb(blocking),
    'files_missing_columns',unmapped,'issues',issues,'checked_at',now());
  PERFORM set_config('app.dq_summary_org', '', true);
  RETURN result;
END $function$;
```

### 03_query_performance.undo.review.sql

```sql
-- Review-time undo; recapture live definitions and ACLs before application.
CREATE OR REPLACE FUNCTION public.appeal_workbench(p_org uuid)
 RETURNS TABLE(denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[], category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis integer, appeal_deadline date, days_left integer, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date, recovered_amount numeric, attachments jsonb, updated_at timestamp with time zone, standard_estimate numeric, default_rate numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return query
  with g as (select * from appeal_group_rates(p_org) r where r.closed >= v_min),
  base as (
    select d.id, a.id aid, a.status ast,
      case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end lc,
      coalesce(py.name, 'Unknown payer') pn,
      d.carc dc, d.rarc dr, coalesce(d.category, 'other') cat, coalesce(d.denied_amount, cl.charge) amt,
      line_expected_allowed(p_org, d.payer_id, cl.cpt, cl.units, cl.charge) ex, g.rate gr, g.closed gc, d.appeal_deadline dl,
      c.claim_number cn, cl.cpt cp, a.letter_text is not null hl, coalesce(a.letter_ai, false) la, a.sent_at, a.pending_at, a.closed_at,
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at
    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
          and (d.appeal_deadline is null or d.appeal_deadline >= current_date))))
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl and b.cat <> 'eligibility', b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at,
    case when b.cat = 'timely_filing' then null else round(b.ex * v_over, 2) end, v_over
  from base b order by b.dl nulls last, b.amt desc;
end $function$;

CREATE OR REPLACE FUNCTION public.data_quality_issues(p_org uuid)
 RETURNS TABLE(line_id uuid, issue text, claim_ref text, dos date, code text, detail text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE has_cpt_ref boolean := EXISTS (SELECT 1 FROM ref_mpfs LIMIT 1); has_icd_ref boolean := EXISTS (SELECT 1 FROM ref_icd10 LIMIT 1);
BEGIN
  IF NOT public.dq_can_read(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  WITH l AS (
    SELECT cl.id, cl.cpt, cl.icd10, cl.charge, cl.paid, cl.modifiers, cl.units, c.claim_number, c.dos, c.payer_id, c.provider_id, cl.claim_id, c.patient_hash, pr.npi AS rendering_npi
      FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id LEFT JOIN providers pr ON pr.id = c.provider_id AND pr.org_id = c.org_id WHERE c.org_id = p_org
  ), mask AS (SELECT l.*, CASE WHEN l.claim_number IS NULL THEN '—' ELSE '••••' || right(l.claim_number, 4) END AS ref FROM l)
  SELECT m.id, 'missing_charge'::text, m.ref, m.dos, m.cpt, 'Billed amount is missing'::text FROM mask m WHERE m.charge IS NULL
  UNION ALL SELECT m.id, 'future_dos', m.ref, m.dos, m.cpt, 'Date of service is in the future' FROM mask m WHERE m.dos > current_date
  UNION ALL SELECT m.id, 'old_dos', m.ref, m.dos, m.cpt, 'Date of service is more than 3 years old' FROM mask m WHERE m.dos < current_date - interval '3 years'
  UNION ALL SELECT m.id, 'nonpositive_charge', m.ref, m.dos, m.cpt, 'Billed amount is zero or negative' FROM mask m WHERE m.charge IS NOT NULL AND m.charge <= 0
  UNION ALL SELECT m.id, 'paid_gt_billed', m.ref, m.dos, m.cpt, 'Paid amount is greater than billed' FROM mask m WHERE m.charge > 0 AND m.paid > m.charge
  UNION ALL SELECT m.id, 'unknown_cpt', m.ref, m.dos, m.cpt, 'CPT/HCPCS code not found in reference tables' FROM mask m
     WHERE has_cpt_ref AND NOT EXISTS (SELECT 1 FROM ref_hcpcs h WHERE h.code = upper(m.cpt)) AND NOT EXISTS (SELECT 1 FROM ref_mpfs f WHERE f.cpt = upper(m.cpt))
  UNION ALL SELECT m.id, 'unknown_icd10', m.ref, m.dos, x.code, 'ICD-10 code not found in reference tables' FROM mask m
     CROSS JOIN LATERAL unnest(m.icd10) AS x(code)
     WHERE has_icd_ref AND x.code IS NOT NULL AND btrim(x.code) <> '' AND NOT EXISTS (SELECT 1 FROM ref_icd10 i WHERE i.code = upper(replace(x.code, '.', '')))
  UNION ALL SELECT d.id, 'duplicate_line', d.ref, d.dos, d.cpt,
    'Same patient, date, code, modifiers and rendering NPI on different claims'
  FROM (
    SELECT n.*,
      dense_rank() OVER (PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi ORDER BY n.claim_number, n.claim_id) AS claim_rank,
      row_number() OVER (PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi, n.claim_id ORDER BY n.id) AS line_rank
    FROM (
      SELECT m.*, ARRAY(SELECT v FROM unnest(coalesce(m.modifiers, '{}'::text[])) u(v) ORDER BY v) AS modifier_key
      FROM mask m
      WHERE nullif(btrim(m.patient_hash), '') IS NOT NULL
        AND nullif(btrim(m.rendering_npi), '') IS NOT NULL
        AND NOT (coalesce(m.modifiers, '{}'::text[]) && ARRAY['76','77'])
    ) n
  ) d WHERE d.claim_rank > 1 AND d.line_rank = 1
  UNION ALL SELECT m.id, 'payer_unconfirmed', m.ref, m.dos, m.cpt, 'Payer name not yet matched to the standard list' FROM mask m
     JOIN payers p ON p.id = m.payer_id WHERE NOT p.standard_confirmed
  UNION ALL SELECT m.id, 'missing_provider', m.ref, m.dos, m.cpt, 'Rendering provider not matched' FROM mask m WHERE m.provider_id IS NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.data_quality_report(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result jsonb; total bigint; flagged bigint; issues jsonb; blocking text[] := '{}'; unmapped bigint; missing_charge bigint;
BEGIN
  IF NOT public.dq_can_read_summary(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  -- Lets the nested line-level call run for summary-only callers (sales); cleared before returning.
  PERFORM set_config('app.dq_summary_org', p_org::text, true);
  SELECT count(*) INTO total FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id WHERE c.org_id = p_org;
  WITH d AS (SELECT * FROM public.data_quality_issues(p_org))
  SELECT (SELECT count(DISTINCT line_id) FROM d WHERE issue <> 'payer_unconfirmed'),
         (SELECT count(*) FROM d WHERE issue = 'missing_charge'),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('code', issue, 'count', n) ORDER BY n DESC), '[]'::jsonb)
            FROM (SELECT issue, count(*) n FROM d GROUP BY issue) s)
    INTO flagged, missing_charge, issues;
  SELECT count(*) INTO unmapped FROM files WHERE org_id = p_org AND status = 'needs_mapping';
  IF total = 0 THEN blocking := array_append(blocking, 'no_claim_lines'); END IF;
  IF missing_charge > 0 THEN blocking := array_append(blocking, 'missing_charge'); END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('837P','charge_detail')) THEN
    blocking := array_append(blocking,'missing_claims_file');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('835','payment_detail')) THEN
    blocking := array_append(blocking,'missing_835');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type='ar_aging') THEN
    blocking := array_append(blocking,'missing_ar_aging');
  END IF;
  result := jsonb_build_object('total_lines',total,'passed_lines',total-flagged,
    'score',CASE WHEN total=0 THEN 0 ELSE floor(100.0*(total-flagged)/total)::int END,
    'blocking',cardinality(blocking)>0,'blocking_reasons',to_jsonb(blocking),
    'files_missing_columns',unmapped,'issues',issues,'checked_at',now());
  PERFORM set_config('app.dq_summary_org', '', true);
  RETURN result;
END $function$;
```

### 04_report_view_once.proposed.sql

```sql
-- PROPOSED ONLY. New private idempotency receipts; do not delete/rewrite historical audit rows.
CREATE TABLE public.report_view_receipts (
  actor_id uuid NOT NULL,
  visit_id uuid NOT NULL,
  report_id uuid NOT NULL,
  org_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(actor_id,visit_id,report_id)
);
GRANT ALL ON public.report_view_receipts TO service_role;
ALTER TABLE public.report_view_receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY report_view_receipts_service ON public.report_view_receipts
FOR ALL TO service_role USING(true) WITH CHECK(true);
-- No anon/authenticated table access; only the verified function writes receipts.
CREATE OR REPLACE FUNCTION public.log_report_view_once(p_report uuid,p_visit uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$
DECLARE r public.reports; inserted integer;
BEGIN
  IF auth.uid() IS NULL OR p_visit IS NULL OR NOT public.security_session_valid() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
  END IF;
  SELECT * INTO r FROM public.reports WHERE id=p_report;
  IF r.id IS NULL OR NOT public.can_see_phi(r.org_id) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
  END IF;
  IF NOT public.report_release_visible(r.id) OR r.unpublished_at IS NOT NULL OR
     public.run_hold_reason(r.run_id) IS NOT NULL THEN
    RAISE EXCEPTION 'Report unavailable' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.report_view_receipts(actor_id,visit_id,report_id,org_id)
  VALUES(auth.uid(),p_visit,r.id,r.org_id) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS inserted=ROW_COUNT;
  IF inserted=1 THEN
    INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
    VALUES(auth.uid(),r.org_id,'view_report','reports',r.id);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.log_report_view_once(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.log_report_view_once(uuid,uuid) TO authenticated;
-- Historical versions: separate authorized history-view logging remains intact.
-- Client uses one visit UUID per actual page opening; retry/re-render keeps it, new visit renews it.
-- Switch all report-view callers together; legacy log_event remains for other audited actions.
```

### 04_report_view_once.undo.review.sql

```sql
-- Revert caller to its captured previous implementation BEFORE revoking this function.
REVOKE ALL ON FUNCTION public.log_report_view_once(uuid,uuid) FROM PUBLIC,anon,authenticated;
-- Retain receipts, table RLS, helper and hash-chained activity rows. No audit-row deletion.
```

### 05_partial_status_enum.proposed.sql

```sql
-- PROPOSED ONLY; commit separately BEFORE the dependent migration.
ALTER TYPE public.run_status ADD VALUE IF NOT EXISTS 'partial';
```

### 06_partial_status_guard.proposed.sql

```sql
-- PROPOSED ONLY; enum migration must already be committed. No historical runs updated.
CREATE OR REPLACE FUNCTION public.audit_run_partial_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('complete','qa_pending') AND (
    EXISTS(SELECT 1 FROM public.engine_jobs WHERE run_id=NEW.id AND status='failed') OR
    EXISTS(SELECT 1 FROM public.audit_job_runs WHERE run_id=NEW.id AND kind='engine' AND status='failed')
  ) THEN
    NEW.status := 'partial';
    INSERT INTO public.audit_log(org_id,action,entity,entity_id)
    VALUES(NEW.org_id,'audit_marked_partial','audit_runs',NEW.id);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.audit_run_partial_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.audit_run_partial_guard() TO service_role;
CREATE TRIGGER audit_run_partial_guard BEFORE UPDATE OF status ON public.audit_runs
FOR EACH ROW EXECUTE FUNCTION public.audit_run_partial_guard();

CREATE OR REPLACE FUNCTION public.run_hold_reason(p_run uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_excl text; v_mon text; v_failure text;
begin
  IF EXISTS(SELECT 1 FROM public.engine_jobs WHERE run_id=p_run AND status='failed')
     OR EXISTS(SELECT 1 FROM public.audit_job_runs WHERE run_id=p_run AND kind='engine' AND status='failed') THEN
    v_failure := 'Partial audit: one or more checks failed; not ready for release';
  END IF;
  select case when exists (select 1 from exclusion_checks where run_id = p_run and result in ('possible_match','confirmed_match')
                           and review_decision is null)
              then 'Exclusion list match waiting for admin review' end into v_excl;
  if exists (select 1 from audit_runs where id = p_run and monitoring_month is not null) then
    v_mon := public.monitoring_review_reason(p_run);
  end if;
  return nullif(concat_ws('; ', v_excl, v_mon, v_failure), '');
end $function$;

-- Current queue failure behavior stays failed; engines/calculators/retries are untouched.
```

### 06_partial_status_guard.undo.review.sql

```sql
-- Compatible worker rollback first; never relabel partial runs complete.
DROP TRIGGER IF EXISTS audit_run_partial_guard ON public.audit_runs;
CREATE OR REPLACE FUNCTION public.run_hold_reason(p_run uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_excl text; v_mon text;
begin
  select case when exists (select 1 from exclusion_checks where run_id = p_run and result in ('possible_match','confirmed_match')
                           and review_decision is null)
              then 'Exclusion list match waiting for admin review' end into v_excl;
  if exists (select 1 from audit_runs where id = p_run and monitoring_month is not null) then
    v_mon := public.monitoring_review_reason(p_run);
  end if;
  return nullif(concat_ws('; ', v_excl, v_mon), '');
end $function$;

-- Retain enum label/helpers/data and append-only audit events.
```
