# Task 7 — read-only rename inventory

The preview code is already largely RevControl following Mesum's previous instructions. This task did NOT rename anything. Required task6 invitation copy deliberately says Revlens; this is listed rather than silently changing Fiza's requested wording. Published branding and hosted Auth/From settings have not been re-read from a deployment and are not established by source.

| Area | User-facing source state / remaining Revlens |
|---|---|
| Logo/wordmark/favicon | Shared Logo/Brand and current image pointer say RevControl. Stored old assets and historical image filenames are not display copy. Existing signed PDFs are immutable and may retain the older logo. |
| Page titles/public pages | Leaf route titles are REVCONTROL; source scan found no old user-facing brand title. Public Home keeps a technical revlens-home CSS class, not a wordmark. |
| Practice/staff/admin | Visible branding uses RevControl. StagingDataCard shows `staging+<role>@revlens.test` in its synthetic-account instruction. |
| Email templates | src/lib/email-templates.ts invitation subject, heading, platform sentence and security sentence say Revlens per task6. Existing welcome/account footer and other app emails use REVCONTROL. |
| Sender name/addresses | Source default From is REVCONTROL by UControl Billing; actual EMAIL_FROM_NAME/legacy EMAIL_FROM and hosted Auth sender unverified. Approved team recipient is revlensucontrolbilling@gmail.com (address, not brand). |
| Web report/PDF | Current renderer/mapper brand uses REVCONTROL. Historical stored payload text and signed documents cannot be certified by a source-only scan; no evidence is rewritten. |
| Audit Guide | Visible brand is RevControl; session/greeting keys retain revlens names internally. |
| Help guides | Current guide source uses REVCONTROL; no remaining visible old product name found. Draft labels retained. |
| BAA — LEGAL | Current canonical source uses REVCONTROL; stored signed PDFs may have old Revlens branding/text. Never rewrite signed agreement evidence to implement a rename. Lawyer approval/re-acceptance decision required for any future legal version change. |
| Terms — LEGAL | Current source uses REVCONTROL; published copy not freshly verified; no change by this task. |
| Privacy — LEGAL | Current source uses REVCONTROL; published copy not freshly verified; no change by this task. |
| Report disclaimer — LEGAL | Current source uses REVCONTROL; historical stored reports may retain old wording; no update by this task. |
| Hosted sign-up verification — Auth | Hosted email template/configuration cannot be inferred from the app; old Revlens wording may remain. Inventory incomplete until hosted read is available. |

Excluded internal-only occurrences: styles/CSS, browser storage/event keys, hero asset filename, synthetic CAPTCHA probe addresses, Sentry client tag, staging generator email domain. They are not renamed by this inventory.