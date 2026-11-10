# HIPAA risk assessment — legal-review draft

Date: 10 November 2026. Not legal advice, a compliance certification, or authorization to handle PHI. Owner/reviewer: CEO and appointed security/privacy leads; appointments and signatures pending.

## Scope and launch boundary

REVLENS processes medical billing files, claims/remittances, notes, reports, appeals and recovery evidence. Inventory each service that stores, transmits or can access those data, including backups, support, OCR, direct AI, email, logging and development tools. Record actual vendor, purpose, agreement, region, subprocessors and access owner outside this public repository.

**Synthetic-only restriction:** Lovable does not sign a HIPAA BAA. PHI must not enter Lovable hosting, Cloud, previews, logs or AI gateway. A direct Anthropic agreement alone does not cover the hosting path. A separately BAA-covered architecture, vendor agreements and permitted data flow must be independently verified before real-chart launch. Never put agreements' confidential details or patient examples in this document.

## Risk register

Qualitative priorities below are assessment judgments, not measured incident probabilities.

| Risk                                                | Priority | Existing mitigation / evidence                                         | Gap / release evidence required                                                                           |
| --------------------------------------------------- | -------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| PHI reaches an uncovered host, AI gateway or vendor | Critical | Synthetic-only rule; direct-AI disclosure boundary                     | Complete data-flow inventory and signed applicable vendor BAAs; hosting approval                          |
| Tenant/role data exposure                           | Critical | Session guards, tenant policies, `tests/sql/role_isolation_matrix.sql` | Disposable positive/negative controls and authenticated multi-tenant staging results                      |
| Financial evidence silently deleted                 | Critical | Preview deletion/retention held                                        | Pending financial SQL, provenance exclusion, full rollback and isolated preservation evidence             |
| Ledger duplicates or overwritten payment evidence   | High     | Deterministic source-based recovery; review inventory                  | Lossless identity/payment path; defensible Identified before/after; no guessed merge                      |
| AI hallucination, injection or residual identifiers | High     | Number/span checks, disclosure guard, prompt promotion gates           | Adversarial redaction/schema tests, trusted real-provider synthetic regression, vendor/model verification |
| Incomplete or unrecoverable backup                  | High     | Backup requirement and rollback snapshots                              | Actual dated backup/storage inventory plus isolated full restore rehearsal                                |
| Retention promise differs from execution            | High     | Public90-day promise, preview purge held                               | Canonical90-day lifecycle approval, complete dry-run and safe job evidence; no purge now                  |
| Account compromise / sensitive export without MFA   | High     | Staff MFA, step-up, API key AAL2 gate                                  | Every export/download boundary and normal practice enrollment tested                                      |
| Sensitive data in support/email/telemetry           | High     | Shared scrubbers, safe templates, summary-only CRM                     | Provider/from/auth-sender verification and outbound failure tests                                         |
| Vulnerable dependency or stale release              | High     | CI dependency gate and pinned readers                                  | Current scan artifacts, parser compatibility and protected required checks                                |

## Review and approval

For each gap assign an accountable owner, dated mitigation, residual-risk decision and evidence link. Reassess after a vendor/data-flow change or incident. Security/privacy leads and legal reviewer must sign off on actual controls; an unchecked box is not acceptance. Supporting records: `SECURITY.md`, `PENDING_SQL_REGISTER_2026-11-09.md`, `CI_ACCEPTANCE.md`, `BACKUP_RESTORE_RUNBOOK_DRAFT.md`. Existing security inventory contains historical values: verify against current code before relying on it.
