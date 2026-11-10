# Summit TEST correction and comparison — 2 November 2026

## Implemented and verified

- DQ-only classification now reports six cross-claim copies; same-claim biopsy repeats are not duplicate issues. Engine SQL and dollar calculations were not edited. Existing run snapshots were not rewritten.
- Migration: applied `drizzle/migrations/0092_data_quality_cross_claim_duplicates.sql`, mirrored byte-for-byte as `supabase-source/migrations/0094_data_quality_cross_claim_duplicates.sql`.
- Test Summit specialty restored from Orthopedics to Dermatology; scoped Test guard and `qa_approved_restore_dermatology` audit entry verified at 10:43:29 UTC.
- Parser now selects X12 rather than CSV on overlapping canonical claim/payment keys, including replay; non-overlapping records remain eligible. Upload rows show source-filename warnings.
- 35 focused Vitest tests, 4 Bun parser tests and 3 read-only SQL fixture assertions passed. Latest preview compilation: build OK.

## Not verified / blockers

- No genuine signed-in ingestion/replay or new audit was executed. Available preview session is signed out; minted sessions cannot satisfy the app session check. No authentication bypass used.
- Existing run remains `running`: Modifier failed; specialty skipped under its prior Orthopedics configuration. No published report. Five files remain `needs_mapping`.
- Source-choice unit tests do not prove the entire persistence/recovery path. Existing imported data was not replayed or rewritten. Concurrent uploads, legacy ambiguous payment matching and source deletion/replacement require separate validation.
- All current uploads add 15 claims/27 lines within the audit period: 1,444 claims/1,940 lines rather than the isolated fixture’s 1,429/1,913. Counts cannot match the old fixture with all current uploads included.
- No deployment, new secrets, email or Zoho actions; real uploads remain Off.

## Comparison (historical saved findings/original synthetic-file calculation, NOT a fresh run)

| Metric                   | Requested / golden |                Available prior result | Fresh rerun            |
| ------------------------ | -----------------: | ------------------------------------: | ---------------------- |
| Cross-claim duplicates   |                  6 | 6 (new live read-only classification) | Pending                |
| Same-claim biopsy claims |                  8 |            8; no longer DQ duplicates | Pending                |
| Missing diagnoses        |                 10 |                                    10 | Pending                |
| 17004 + 17000            |                  5 |                                     5 | Pending                |
| Blue Cross denial rate   |             13.73% |                                13.73% | Pending                |
| Medicare denial rate     |              7.63% |                                 7.63% | Pending                |
| A/R days                 |               45.7 |                                  45.7 | Pending                |
| A/R over 90 days         |             21.21% |                                21.21% | Pending                |
| Net collection rate      |             78.94% |                                78.94% | Pending                |
| Alice / Bob modifier 25  |    96.62% / 61.86% |             96.62% / 61.86% from file | Pending; engine failed |
| Alice / Bob top-two E/M  |    71.01% / 13.54% |                       71.01% / 13.54% | Pending                |
| Blue Cross underpayment  |      130 / $861.02 |         130 / $861.02 period variance | Pending                |

The uploaded older JSON instead expects 132 / $872.58; the user-directed 130 / $861.02 is the comparison target, not a reason to change dollar calculations. Headline change cannot be proven without the deleted prior report and a complete fresh report.

## Changed files

`src/lib/upload-source.ts`, `tests/upload-source.test.ts`, `tests/sql/upload_duplicate_rule.sql`, `src/backend/fns/parse-file.server.ts`, `src/components/upload/UploadCenter.tsx`, `src/types.ts`, `src/backend/AGENTS.md`, both migration files, this report and `roadmap.md`.

## Exact applied SQL

```sql
CREATE OR REPLACE FUNCTION public.data_quality_issues(p_org uuid)
RETURNS TABLE(line_id uuid, issue text, claim_ref text, dos date, code text, detail text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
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
      dense_rank() OVER (PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi ORDER BY claim_number, claim_id) AS claim_rank,
      row_number() OVER (PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi, claim_id ORDER BY id) AS line_rank
    FROM (
      SELECT m.*, ARRAY(SELECT v FROM unnest(coalesce(m.modifiers, '{}'::text[])) u(v) ORDER BY v) AS modifier_key
      FROM mask m
      WHERE nullif(btrim(patient_hash), '') IS NOT NULL
        AND nullif(btrim(rendering_npi), '') IS NOT NULL
        AND NOT (coalesce(modifiers, '{}'::text[]) && ARRAY['76','77'])
    ) n
  ) d WHERE d.claim_rank > 1 AND d.line_rank = 1
  UNION ALL SELECT m.id, 'payer_unconfirmed', m.ref, m.dos, m.cpt, 'Payer name not yet matched to the standard list' FROM mask m
     JOIN payers p ON p.id = m.payer_id WHERE NOT p.standard_confirmed
  UNION ALL SELECT m.id, 'missing_provider', m.ref, m.dos, m.cpt, 'Rendering provider not matched' FROM mask m WHERE m.provider_id IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.data_quality_issues(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.data_quality_issues(uuid) TO authenticated, service_role;

```
