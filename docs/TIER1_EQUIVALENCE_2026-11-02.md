# Tier 1 equivalence: demo-isolation view vs base tables (2 Nov 2026)

Test practice only (Summit TEST, synthetic golden data, 1,429 claims / 1,913 lines), audit run `4ad15d8a`.
Every engine call ran inside a sub-block that was rolled back; the outer block ended with `RAISE`, so nothing was kept.
No engine body, rule or dollar formula was edited. SQL: `tests/sql/tier1_engine_equivalence_rollback.sql`.

## Stuck audit

- Modifier use was claimed 7 times between 11:51 and 12:44 UTC. Each attempt ran until the 5-minute limit (last attempt 417 s).
- Cause of the endless "11/12": the cancelled query rolled back the check's own status, so it stayed "queued";
  missing-queue recovery restarted it every ~15 min (12:05, 12:21, 12:36). Fixed by migration 0096.
- Run marked `failed`, reason "Modifier use timeout" (audit log `qa_mark_failed_modifier_timeout`).

## Inputs (view vs base table, rows in one but not the other, both directions)

| Input         | Rows  | View-only | Base-only |
| ------------- | ----- | --------- | --------- |
| claims        | 1,429 | 0         | 0         |
| claim_lines   | 1,913 | 0         | 0         |
| remits        | 1,913 | 0         | 0         |
| denials       | 198   | 0         | 0         |
| ar_snapshots  | 10    | 0         | 0         |
| v_audit_lines | 1,913 | 0         | 0         |

## Engines

| Engine          | Current (view)                     | New (base tables)                                                                           | Identical                                 | Current time      | New time  |
| --------------- | ---------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------- | --------- |
| enrollment      | 3 findings, $0                     | 3, $0                                                                                       | yes                                       | 330 ms            | 8 ms      |
| hygiene         | 2, $0                              | 2, $0                                                                                       | yes                                       | 448 ms            | 33 ms     |
| ar              | 4, $2,700.00                       | 4, $2,700.00                                                                                | yes                                       | 1,069 ms          | 10 ms     |
| exclusion       | 4, $0                              | 4, $0                                                                                       | yes*                                      | 2,582 ms          | 2,469 ms  |
| icd10           | 3, $0                              | 3, $0                                                                                       | yes*                                      | 2,272 ms          | 109 ms    |
| underpayment    | 11, $5,106.58                      | 11, $5,106.58                                                                               | yes                                       | 1,278 ms          | 260 ms    |
| em_distribution | 2, $0                              | 2, $0                                                                                       | yes                                       | 8,684 ms          | 14 ms     |
| specialty       | 2, $0                              | 2, $0                                                                                       | yes                                       | 5,498 ms          | 12 ms     |
| workflow        | 0, $0                              | 0, $0                                                                                       | yes                                       | 14,482 ms         | 14,200 ms |
| ncci            | 5, $4,491.55                       | 5, $4,491.55                                                                                | yes*                                      | 24,047 ms         | 10,980 ms |
| denials         | 9, $10,377.15 (today's saved run)  | 9, $10,377.15                                                                               | yes                                       | 38,516 ms (queue) | 32,025 ms |
| modifiers       | never finished (7 × 5-min timeout) | 2 findings, $0; mod 25 Alice 96.62% (200/207), Bob 61.86% (133/215); 11 global-period lines | not comparable directly; inputs identical | >300,000 ms       | 42 ms     |

\* Same values; only list order (icd10 provider list, ncci line_ids) or freshly generated exclusion check IDs differ. Re-checked ignoring order/new IDs: identical.
Denials current arm exceeded the tool's request limit, so it was compared against today's committed run on the same data.

New total on Tiny: about 58 s of engine time (largest: denials 32 s); every engine is well under the 5-minute limit.

## Proposed change (NOT applied — awaiting approval)

```sql
ALTER FUNCTION public.engine_enrollment(uuid) SET search_path = public;
ALTER FUNCTION public.engine_hygiene(uuid) SET search_path = public;
ALTER FUNCTION public.engine_ar(uuid) SET search_path = public;
ALTER FUNCTION public.engine_exclusion(uuid) SET search_path = public;
ALTER FUNCTION public.engine_icd10(uuid) SET search_path = public;
ALTER FUNCTION public.engine_underpayment(uuid) SET search_path = public;
ALTER FUNCTION public.engine_underpayment_legacy(uuid) SET search_path = public;  -- not separately timed; reached only through engine_underpayment
ALTER FUNCTION public.engine_em_distribution(uuid) SET search_path = public;
ALTER FUNCTION public.engine_specialty(uuid) SET search_path = public;
ALTER FUNCTION public.engine_workflow(uuid) SET search_path = public;
ALTER FUNCTION public.engine_ncci(uuid) SET search_path = public;
ALTER FUNCTION public.engine_denials(uuid) SET search_path = public;
ALTER FUNCTION public.engine_modifiers(uuid) SET search_path = public;
```

Consequence: the Summit demo builder must not be used again (its rows would no longer be hidden from ordinary audits). No candidate indexes needed.
