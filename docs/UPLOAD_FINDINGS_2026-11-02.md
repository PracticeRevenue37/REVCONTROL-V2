# Upload findings — 2 November 2026

## Implemented

- Required-column-first detection; exact synthetic Summit charge/payment headers pass. Ambiguity still requires mapping.
- Unknown optional uploads show Not used in the audit. Database readiness requires parsed claims, payments and A/R, not completion of every mapping task.
- Ten-minute processing failures persist with UPLOAD_TIMEOUT and a durable admin alert. Existing minute maintenance performs the transition; display can lag by up to one minute. No extra recurring job was added.
- Late completion and retry on the expired row are rejected. Upload again; this does not roll back rows already imported.
- Existing ZIP skip lists preserved.

## Verification

63 Vitest tests, 4 generated synthetic parser tests passed. Disposable localhost SQL assertions passed: optional unknown does not block complete required data; missing A/R blocks; ten minutes expires but 9:59 does not; one alert only; late completion is rejected. Local database stopped afterwards.

Readback confirms processing columns/function exist, the reported quarantined file is now failed with UPLOAD_TIMEOUT, and one timeout audit event exists. Authenticated browser/start-audit flow and admin email delivery remain unverified. No audit engines executed or altered.

## Cleanup not executed

Approved inventory: 17 November 2 files (4 roots, 13 members), 16 TS claims/29 lines, 26 remits, 26 denials, 2 A/R snapshots, 51 fee rows, 2 staff rows, 69 CPT-frequency rows.
Period counts remain 1444/1940; all dates 1445/1942. Newer claims_837p.txt owns 1429 golden claims, so deleting it before authorized October 30 reprocessing would delete golden data. No files/storage objects/operational rows were deleted.

## Lab not created

fizarashid456+lab@gmail.com does not exist. Owner must use normal signup/verification for Upload Lab TEST, then admin applies audited Test flag with step-up. No passwords invented, no confirmation/security bypass.

## Changed files and exact SQL

- src/backend/fns/parse-file.server.ts
- src/components/upload/UploadCenter.tsx
- src/lib/data-quality.ts
- src/types.ts
- tests/upload-timeout.test.ts
- tests/sql/upload_readiness_timeout_local.sql
- AGENTS.md, docs/PROJECT_RECORD.md, roadmap.md
- Applied drizzle/migrations/0099_upload_required_data_and_timeout.sql, byte-identical mirror supabase-source/migrations/0101_upload_required_data_and_timeout.sql. That file contains the complete exact applied SQL; no separate SQL remains to run.

No new secrets, no publish. Database changes apply to the shared database even though presentation code is unpublished. Timeout cleanup of partial canonical imports remains a separate safety limitation.
