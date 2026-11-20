# RevControl HIPAA risk assessment

**Draft for counsel review** · 20 November 2026 · Owner/sign-off: unassigned.

## Scope and current boundary

RevControl by UControl Billing analyzes claims, remittances, aging, provider information and selected chart notes. Tier 1 uses deterministic database rules; Tier 2 uses the existing chart-review/de-identification path, then coder review. Monetary findings come from rules/data, not AI. Source evidence: `src/backend/fns/AGENTS.md`, `src/backend/fns/_shared/disclosure.server.ts`, `src/lib/ai-output.ts`.

Live currently contains synthetic data by Fiza's statement; `uploads.accept_real=false` was independently read on 20 November. This assessment is not HIPAA certification, an authorization to process PHI, or proof that hosting, contracts or deployed controls meet HIPAA. A database migration alone cannot make a non-approved application runtime suitable for PHI.

## Data flow and assets

1. Users authenticate through the app's security boundary. Practice roles read their own authorized published data; coder/admin review access is separately gated.
2. Authorized uploads enter private storage through bounded content/ZIP validation and organization-scoped batches. Raw objects may contain PHI; field encryption does not encrypt away their sensitivity.
3. Parsers create organization-scoped inputs. Queue workers run the 13 existing audit checks; deadlines/retries remain unchanged.
4. Selected Tier 2 notes follow the existing de-identification and direct-model path. Pattern filtering is a safeguard, not proof of Safe Harbor or Expert Determination.
5. Published versions drive reports, browser printing and recovery. The default-OFF server-PDF path requires a version-bound bundle whose snapshot SQL remains unapplied.
6. Emails carry portal links and bounded workflow fields, not patient details or dollar figures. A requested signed BAA PDF is verified against its recorded hash before attachment. Booking carries business contact details only. Paubox is prepared but not delivery-verified; Gmail remains the existing sender.
7. Audit/security events and scrubbed operational errors are separate evidence. The Audit Guide keeps chat in session storage; this does not establish that all providers have zero retention.

Inventory vendors for application hosting, database/auth/storage, AI, email and connector transport, CAPTCHA, error tracking, DNS, backups, support and employee endpoints. Record signed agreements, service scope, retention, subcontractors, access and incident contacts in a restricted register. Do not put credentials or PHI in these drafts.

## Initial risk register

| Risk | Initial priority | Present safeguard | Required closure evidence |
|---|---|---|---|
| PHI reaches a service without an applicable agreement | Critical | Real uploads OFF; disclosure checks | Signed vendor BAAs and approved complete data-flow map, including app runtime and connectors |
| Cross-practice or overbroad staff access | High | Session guards, role/tenant checks and RLS in source | Successful own-row controls and denied cross-tenant reads/writes as genuine role sessions; resolve 113-table elevated-grant proposal |
| Lost/deleted evidence or incomplete recovery | High | Immutable signed PDFs, retained logs, purge held | Separate object/key backup plus isolated restore, financial/history parity and measured RPO/RTO |
| AI de-identification misses identifiers | High | Bounded schemas, pattern rejection, coder workflow | Approved de-identification method, adversarial evaluation and signed direct-provider BAA; no new AI route exception |
| Email leaks or duplicate uncertain delivery | High | No-PHI/no-dollar bodies, attachment hash checks | Paubox approved domain and exact plus-address receipt; independent Auth-mail verification; no blind provider retry |
| Timeout/load stalls reports | High | Existing queue/deadline/retry controls | Twenty-run hold-only load test with safe cleanup and measured ready-to-publish time; not run today |
| Retention policy differs from implementation | High | Purges held in preview | Counsel-approved schedule/holds and tested financial-preserving lifecycle; public 90-day prose and older 180-day inventory are not operational proof |
| Incomplete administrative procedures | High | Draft checklists and operational logs | Named officers, access reviews, workforce training, incident/restore exercises and signed residual-risk acceptance |

## Method, review and approval

Assess likelihood and impact with the security/privacy officers; the priorities above are provisional, not a quantitative finding. Record each finding, responsible owner, remediation, due date, evidence and accepted residual risk. Review at least annually and after a material vendor, architecture, access, incident or PHI-flow change. Counsel must approve scope and contracts before any opening decision.

**Known limitations:** no live load/journey/role acceptance was run today, no restore drill occurred, hosted Auth delivery and target High Compliance settings are unverified. Offline passes do not close these risks.