# Golden-run preparation — 2 November 2026

## Verified cleanup (Test Summit only)

Audit period: 2025-10-01 through 2026-09-15.

| Item                   |  Before | After |
| ---------------------- | ------: | ----: |
| Period claims          |   1,444 | 1,429 |
| Period lines           |   1,940 | 1,913 |
| All-date TS10xx claims |      16 |     0 |
| All-date TS10xx lines  |      29 |     0 |
| TS payments / denials  | 26 / 26 | 0 / 0 |
| Upload metadata rows   |      34 |     9 |
| Needs-mapping rows     |       5 |     0 |
| Active Tier 1 run      |       1 |     0 |

Removed 25 named upload rows and 25 matching stored objects (Storage API returned 200 and 25 objects), plus their 2 test A/R rows, 51 test fee rows, 2 test staff rows and 81 frequency rows. This includes the explicitly named Nov 2 CPT-frequency export even though it had parsed. Retained `files (1).zip`: its name was not authorized for deletion, and its member rows were removed. Do not replay that archive for the golden run.

Golden CLM rows are byte-identical before/after by aggregate checksums:

- 1,429 claims: `a693dfd6abb392e62999472ba47de5fa`
- 1,913 lines: `480dc870b7604c02ada1e9d89b88ea04`
- 1,913 golden remit rows retained; no golden claim/payment source referenced a deleted upload.

Only run `bc08a712-9183-4ae1-8e41-dc501b31c0d6` was marked failed; `totals.failure_reason` is `Modifier use timeout`. Existing failed dispatch has `ENGINE_TIMEOUT`; all its other dispatch rows were already terminal. No active worker SQL or queued messages were present before cleanup. Audit-log entries: `qa_mark_failed_modifier_timeout`, `qa_option_a_golden_only_cleanup`. No new audit, publication, schema migration, engine edit, new secret or outbound email/Zoho action.

## Specialty

Test Summit is Dermatology. Nine active matching rules were verified, including biopsy-primary and premalignant-destruction checks. A new normal audit selects those rules; the old skipped result is preserved.

## Modifier investigation — no performance change applied

The deployed engine uses `search_path=audit_inputs,public`. Its claim-line view reconstructs every selected field using repeated `jsonb_populate_record(...to_jsonb(row))`, calls the demo eligibility function, and expands filtered claim/denial joins. There are zero active demo batches, but this path still exists.

The exact effective-view EXPLAIN was blocked by the read-only diagnostic role's permission on `summit_input_demo`; no permission was widened. Therefore the actual bottleneck is not yet conclusively proven.

Read-only EXPLAIN ANALYZE of the same predicates against the public view (NOT the effective engine view):

- Modifier 25: 4.479 ms, 422 eligible lines.
- Modifier 59/X: 33.210 ms, zero grouped results.
- Global period: 6.861 ms, 11 matches.

These public-view timings cannot certify engine speed. They show the underlying golden joins are fast in isolation; they do not establish that an index alone fixes the historical timeout. Existing indexes already cover claim ID, claim-line CPT, MPFS CPT, and NCCI code pairs. Full-table scans of ~1,429 claims are not themselves a 100-second bottleneck.

### Follow-up effective-view investigation

The user chose read-only investigation, not index application. A non-executing expanded-view plan, with demo eligibility reduced to false only because no active demo batches exist, reproduces the reconstruction joins without calling the inaccessible function. CTEs were explicitly NOT MATERIALIZED to mimic ordinary view expansion. This is a diagnostic approximation, not the exact authorized engine plan.

Global-period estimated root cost rises from 553.99 (public view) to 16,850.56 (expanded view). The expanded plan has ten nested-loop nodes; filters and claim-ID joins operate on reconstructed JSON expressions, so ordinary column indexes cannot directly serve those expressions. After reconstruction it estimates one qualifying E/M row, whereas the public-view plan observed 940 rows. These are estimated planner costs/cardinalities, not measured runtime or proof of the exact timeout cause.

The smallest view-only candidate is to keep the existing demo/backup CASE and all joins intact but evaluate reconstruction once through a lateral function row:

```sql
-- Proposed shape only; NOT an applied migration.
CROSS JOIN LATERAL jsonb_populate_record(
  NULL::public.claim_lines,
  CASE
    WHEN NOT public.summit_input_demo(t.org_id)
      AND t.id = ANY(b.payment_line_ids)
    THEN coalesce(x.original, to_jsonb(t.*))
    ELSE to_jsonb(t.*)
  END
) restored
-- Select the existing view columns from restored, rather than repeating
-- (jsonb_populate_record(...)).column for each column.
```

A non-executing isolated diagnostic plan confirms this produces one Function Scan for reconstruction instead of repeated field expressions. It does not yet prove the whole-engine benefit or all-case parity. Before presenting a complete CREATE OR REPLACE VIEW migration, verify exact columns/permissions and SQL equality for non-demo, demo, restored backups and removed-batch cases. No grants, views, functions, indexes or engine logic changed.

### Candidate SQL for review only

```sql
CREATE INDEX claims_org_patient_provider_dos_idx
  ON public.claims (org_id, patient_hash, provider_id, dos);
CREATE INDEX claims_org_dos_idx
  ON public.claims (org_id, dos);
```

These indexes preserve all engine predicates/results, including procedure dates before the run window. They are hypotheses, not demonstrated fixes. Do not apply until authorized and an effective-view before/after plan can be obtained. A view optimization might be the appropriate fix, but must preserve demo isolation, backup restoration, authorization and multiplicity and needs its own evidence/proposal; none was implemented.

## Old archive / authoritative expected file

Obsolete attachment: `/mnt/user-uploads/synthetic_data.zip`, member `synthetic_data/golden_expected.json`: 132 lines / $872.58. The read-only mirror is `/tmp/user-uploads/synthetic_data.zip`. Renaming the original to `synthetic_data_OLD_do_not_use.zip` was attempted and refused by the read-only uploaded-files mount; it is NOT renamed. Project memory excludes it from future golden verification.

No other uploaded ZIP containing `golden_expected.json` was found. User-stated authoritative target remains 130 lines / $861.02. Do not rewrite the old JSON to manufacture a match; obtain the authoritative file before the final full comparison.

## Readiness

Data count, mapping and old-active-run blockers are cleared. Not yet “ready to run”: effective Modifier performance remains unverified; proposed index SQL is not approved/applied; obsolete attachment cannot be renamed here and the authoritative JSON is not available in the mounted uploads. User starts the audit, not the agent.

## Files changed

`docs/PROJECT_RECORD.md` (future content-hash and atomic Replace open item only), `roadmap.md`, this report; golden-decision project memory updated. No application code, engine SQL or dollar math changes in this request.
