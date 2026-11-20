# RevControl production migration and go-live runbook

**Draft for counsel review** · 20 November 2026. Planning only: no project was provisioned, exported, restored, repointed, published or opened for real uploads.

## Intended separation and hard gate

Use a company-owned production project with Team-plan eligibility, a signed BAA, the HIPAA add-on, an explicitly selected US region, PITR and project-level High Compliance. Keep this Lovable Cloud backend as synthetic-only staging. These are requested target settings, not verified existing purchases/configuration.

Moving the database is not sufficient: the application runtime, storage, AI, email/connector transport, logging, backups and support paths that can access PHI also need an approved contractual/data-flow boundary. Confirm BAA-covered application hosting before cutover. Lovable Cloud's underlying database technology does not establish company Team/HIPAA coverage. Do not remove this Cloud backend: removal is destructive and is not required to preserve staging.

## 1. Provision and approve the destination

1. Company owner creates the destination, restricts administrator access and records an exact US region privately; do not infer region from “Americas.”
2. Obtain the vendor BAA and enable the organization HIPAA add-on. Team eligibility alone is not approval.
3. Enable High Compliance for the project and verify required PITR, SSL enforcement, network restrictions and retained connection logging. Confirm a usable PITR recovery window and budget; Team daily backups are not PITR.
4. Inventory app/runtime/AI/mail/connector/error vendors and confirm approved agreements and retention. Keep advertising and raw-PHI telemetry out of portal paths.
5. Create independently scoped staging/production credentials through secure stores. Preserve necessary historical encryption-key versions through a restricted authorized process; newly encrypting unrelated staging fixtures uses separate keys. Never print keys or copy PHI into staging.

## 2. Capture source and establish paired applications

Keep uploads OFF and avoid report/financial writes during the cutover window. Record the chosen code release, applied migration journal, function/policy fingerprints, current prompt/flags and baseline record counts in restricted evidence. The user's 20 November 15:34:51 UTC snapshot predates the final-push alerts change; take a fresh export before cutover.

For this Cloud source, use **More → Database → Manage → Settings → Export data → Database → Export → Start export**. Download from the emailed link or saved export in Storage. The export includes database schema/data and user password hashes, but not storage files, function code, secrets or sign-in provider settings. Export limits: one per 24 hours, database up to 200 GiB/export up to 100 GiB; a paused backend must be resumed first.

Separately download needed private objects from **More → Storage**, retain exact paths/checksums, signed BAA/report evidence and encryption-key custody. Do not run a full-dump script or privileged storage-copy service. Reconfigure sign-in providers, redirect URLs, keys and scheduled callbacks at the destination; user-password hashes alone do not migrate those settings.

Establish a separate production application deployment with browser and server connections both pointing to the destination. This Cloud project's generated connection files are managed; do not hand-edit them or assume removing Cloud creates a safe external connection. Use the supported export/self-hosting or separately configured external-project deployment path and verify browser/server/backend pairing. Keep Cloud staging on its own origin with `APP_ENV`/`VITE_APP_ENV=staging`, approved exact email allowlist, ads/CRM disabled and no production PHI. Unset/invalid environment values behave as production and are unsafe defaults for staging.

## 3. Restore drill before cutover

1. Choose a separate approved recovery target and freeze its scope. Preserve the target's current state before any destructive restore.
2. Restore the Cloud export into the company's separate destination/rehearsal project using its supported import process. Cloud Backups cannot restore to another Cloud project: they restore the same project in place only.
3. Restore storage bytes separately; compare paths, counts and checksums, and verify buckets remain private. Restore compatible code, required key versions and sign-in settings independently.
4. Run synthetic sign-in/MFA, own/foreign tenant controls, role refusals, upload/parser/queue, report/version/download/BAA hash, payment/event/history parity and audit-chain checks. Disable outbound delivery until allowlists are verified. Do not enable real uploads in this staging project for a rehearsal.
5. In the company's PITR-enabled recovery environment, rehearse a specific recovery timestamp using the vendor-supported procedure; keep this distinct from Cloud's daily snapshots. PITR does not restore object bytes or external-provider state.
6. Measure last recoverable write, restore start/end, first successful sign-in and full reconciled-service time. Record achieved RPO/RTO and compare with company-approved targets; targets and measurements are not supplied by this document.
7. Remove only manifest-owned synthetic drill artifacts after approved dependency/object cleanup; preserve required audit/incident evidence. An unsafe cleanup path blocks the exercise rather than justifying a broad delete.

Cloud daily recovery: **More → Database → Manage → Backups** shows UTC snapshots, roughly 14 days of daily retention. Restore loses later data and reverts schema; it is permanent and causes several minutes of unavailability. Export the current state first. Cloud offers no arbitrary-time PITR and neither snapshot nor export includes storage bytes.

## 4. Release and rollback

Review every pending SQL dependency and undo, including ledger supersession, appendix snapshots/server PDF, monitoring eligibility/dispatcher, full contract export, elevated grants and Appeals query optimization. Do not apply all proposals merely to clear a checklist; choose explicit scope and obtain go. Preserve applied migration bytes/order and existing audit math/RLS. Run any necessary additive compatibility repair only through a new reviewed migration.

Cutover requires compatible auth callbacks, workers, scheduler tokens, object paths, encryption keys and current v4 prompt. Avoid double schedulers across staging/production. Stop outbound customer delivery until destination/sender/domain checks pass. Publish/repoint only under Fiza's separate release authorization; watch approved operational metrics and access errors after cutover. Rollback cannot recall emails or undo payments/disclosures; after writes resume, returning to an old snapshot loses data. Approve the roll-forward/reconciliation strategy before the window.

## 5. Checklist before switching real uploads ON

- [ ] Company security/privacy officers and counsel approve risk assessment, policies, breach/incident/training/disclaimer drafts and residual risks.
- [ ] Vendor agreements cover the full PHI path, including approved application runtime and direct Tier 2 AI; de-identification method is accepted.
- [ ] Company production Team/BAA/HIPAA add-on, US region, High Compliance, PITR/SSL/network/logging controls are independently verified.
- [ ] Staging/production browser, server, auth, storage, jobs and secrets are demonstrably separated; staging contains only generator fixtures.
- [ ] Exact plus-address mail restriction is verified for app and Auth delivery during acceptance; Paubox From/Reply-To/domain/inbox succeeds before activation. Gmail uncertainty/fallback behavior is understood.
- [ ] Genuine automated role/tenant controls and journeys A/B/C pass with allowed own-row controls, stable persistence, no unapproved publication and safe manifest cleanup.
- [ ] Twenty concurrent synthetic queued runs pass without engine/worker shortcuts; upload-to-ready-to-publish time is measured against an approved target.
- [ ] All required SQL dependencies are applied/read back and tested; optional unsupported features stay OFF; elevated grants and financial-preserving retention are resolved.
- [ ] Report/PDF/BAA evidence hashes, source arithmetic, recovery/payment history, audit chain and Summit golden 130 lines/$861.02 remain correct; v4 active/v5 inactive.
- [ ] Offline full suite, preview/release checks, deployed headers and accessibility pass; database skips are not counted as acceptance.
- [ ] Isolated restore proves database plus objects/keys/sign-in, with approved achieved RPO/RTO and rollback/reconciliation plan.
- [ ] Workforce training/access reviews and incident/restore tabletop are complete; operational alert/feed/receipt acceptance passes.
- [ ] Fiza explicitly authorizes the production-only upload-opening action with fresh proof and hash-chain evidence. The staging switch remains OFF; no opening/publish occurs from this runbook.

Sources: https://supabase.com/docs/guides/platform/hipaa-projects · https://supabase.com/docs/guides/platform/regions · https://supabase.com/docs/guides/platform/backups · https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery · https://docs.lovable.dev/features/database-backups · https://docs.lovable.dev/tips-tricks/self-hosting . Verify vendor settings/current commercial terms before execution.