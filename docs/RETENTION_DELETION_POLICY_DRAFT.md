# Data retention and deletion — legal-review draft

10 November 2026. **Policy target, not proof of implementation.** No purge is authorized. Current90-day alignment and financial safety SQL remain pending; preview destructive maintenance is held. Website promises90days. Legal must resolve client/contractual record requirements before real data.

## Proposed scope

| Data                                                         | Proposed treatment                                                                                                                 | Unresolved decision / evidence                                                                                          |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Non-client raw billing uploads and chart notes               | 90days after the approved lifecycle release/publication trigger; one canonical setting shared by job and screens                   | Confirm client classification and exact trigger for unreleased/failed/draft data; draft receipt clock currently differs |
| Financial claims/remits, appeals, payments/recovery evidence | Never cascade-delete through file removal; preserve evidence and stored report totals                                              | Legal-approved record schedule; provenance and safe PHI minimization design                                             |
| Finished reports                                             | Retain numeric/de-identified totals; mark affected versions superseded, redact removed identifiers only through approved lifecycle | Do not recalculate dollars or restore access to withdrawn versions                                                      |
| Signed agreements and security/audit records                 | Separate restricted retention schedule                                                                                             | Legal decision;90-day raw-file policy is not blanket deletion authority                                                 |
| Backups                                                      | Restricted, inventory-listed copies with approved expiry and restore controls                                                      | Define backup expiry/legal holds and reapply deletion decisions after restore                                           |

## File correction versus retention purge

Soft deletion must record actor/time/controlled reason, hide wrong-file contributions from future audits, preserve bytes/history/shared-source rows and all finished totals. Metadata archival alone is insufficient. Proposed admin restore window is30days; restore must revalidate dependencies, limits, permissions and duplicate arbitration. Both actions need audit-chain records. Practice removal remains paused until this server behavior is proven.

## Dry-run and proof the job ran

Before enabling any purge: obtain backup evidence, inspect complete exact SQL/rollback and pass disposable isolation/golden/preservation tests. Run SELECT-only eligibility counts for files, notes, attachments/drafts and active-job/hold exclusions. Record safe counts and cutoff UTC; never export patient rows to this repository.

An actual approved execution must record scheduled/due/start/finish UTC, job/release ID, effective policy value/cutoff, eligible/processed/skipped/failed counts, fixed error codes and storage/database consistency. Verify retained financial/report fingerprints and audit hash-chain event. Distinguish successful deletion from quarantine, skipped, failed or held. A job being scheduled or a dry-run returning0 is **not** proof it ran. No such new execution evidence is claimed here.

Legal holds suspend affected deletion; log safe scope/authority and later release. Failed deletions retry through the existing bounded queue without losing database history first. Do not change the setting to90 before unsafe old maintenance is protected. Review `PENDING_SQL_REGISTER_2026-11-09.md` and `FINANCIAL_RETENTION_DRY_RUN.sql`.
