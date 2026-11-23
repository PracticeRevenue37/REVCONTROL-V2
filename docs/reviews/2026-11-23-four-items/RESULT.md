# Four items — 23 November 2026

## Safety and outcome

Real uploads independently read OFF. No publication, SQL application, database/account/flag/key/settings changes, AI calls, engine/math/RLS changes or golden-record edits. Only four explicitly requested synthetic email sends occurred.

## Four sample emails

Welcome, password reset, report ready and password changed: exactly four managed `sent` events to revlensucontrolbilling+emailtest@gmail.com at 12:30:26–12:30:28 UTC. Same final shared design; no further redesign requested or performed. Fixed bodies discard the synthetic Summit label and all personal/report metadata by design. Reset is an inert design sample, not an issued reset capability or account action. Samples use the registered managed sender, including its mandatory unsubscribe footer; no unsubscribe bypass. No uncertain-send retry. Inbox/Gmail/Outlook acceptance awaits Fiza.

## Appeal PDF — code only

Added Member ID and patient birth-date envelope fields, pre-generation missing-field confirmation, download warning/acknowledgement, individual signing-provider NPI guard (no group substitution), table-to-salutation spacing, recorded claim number on Re, procedure `99205-25, 1 unit`, and exact CARC 50 meaning requested. Stored templates, their validation, authorization choices, step-up, exact payer binding and audited downloads remain unchanged.

**Source limitation:** current `claims` has no member-ID/birth-date columns and there is no `patients` table; installed `appeal_letter_source` exposes neither. Code never substitutes account/DOS or reads chart text. The rows therefore print “Not on file” for current stored claims and warn before generation/download. Populating these from uploads needs separately approved schema/ingestion/source work; no SQL proposed/applied in this code-only request. CARC 50 is explained as requested; other codes retain their recorded code/RARC without an invented meaning.

The new two-page Summit TEST preview uses wholly fictional in-memory claim/contact values, demonstrates both populated fields, and is not a download of a stored Summit appeal. Both rendered pages inspected: intact table, spacing, paragraph ordering, individual-NPI signature and page counters; signature deliberately stays together on page two.

## Disabled Groups & partners

Admin sidebar filters the enterprise destination through existing `ENTERPRISE_AVAILABLE=false`; shortcuts derive from the same permitted menu (the enterprise destination was not a shortcut already). Shared direct page says exactly “Groups and partner access is coming in a later release.” No availability constant or backend flag changed; no enterprise requests or key controls render.

## Recovery reconciliation — read only

Current included-Test open = 9,485.56 identified + 4,253.67 in progress = **13,739.23**. Not pursued = 517.30; identified total =14,256.53. `_recovery_stats` definition hash still matches approved 0169:1747ae69ae41a07a1fc9b30e8c992273. Open sums full identified_amount in identified/in_progress/won_awaiting_payment, not paid cash netting.

Exactly one additional event since the November20 baseline explains **-28.50**:

- Summit Dermatology Partners TEST, masked claim **••0870**, line **1**, CPT **99212**.
- Ledger UUID5d1a0583-d2c6-423c-a679-6cabd5b4ce6f; claim-line UUID9919d71c-ca1c-461d-b4ee-8d2d35c23458; event28.
- **2026-11-22 00:17:04.072619 UTC**, identified → not_pursued, source **deadline**; amount28.50.
- Appeal deadline **2026-11-21**. Installed sweep changes identified denial lines only when deadline<current_date and records deadline source.
- **Zero recovery events on November23**. The change happened yesterday, not between today's observations. Today's larger displayed number was stale or from an earlier read; exact browser cache/refresh cause and scheduler invocation cannot be reconstructed from retained evidence. No deletion, payment, write-off or engine recalculation is indicated by this event.

## AI inventory — current code and active models

**Not all calls use the organization's Anthropic key.** The signed BAA/HIPAA status is user-confirmed; it does not certify ownership of the configured key or extend coverage to Lovable's gateway.

| Feature | Route / chain | Provider and model |
|---|---|---|
| Audit Guide chat | POST `/api/assistant` → streamText | Lovable AI gateway, LOVABLE_API_KEY; **anthropic/claude-sonnet-5** |
| Executive summary | `/api/public/fn/audit-worker` or `/api/public/cron/audit-worker` → _narrative → buildNarrative; run-audit entry shares it | Direct Anthropic with ANTHROPIC_API_KEY; active narrative prompt **version2 / claude-sonnet-5-5** |
| Tier2 chart review | `/api/public/fn/chart-review` start/tick; cron audit-worker → reviewTick → reviewEncounter | Direct Anthropic with ANTHROPIC_API_KEY; active chart_review prompt **version4 / claude-sonnet-5-5** |
| Chart connection/preflight probes | Chart start/tick → aiPreflight | Direct Anthropic, same active chart-review model; synthetic ping |
| Admin connection/summary test | `/api/public/admin-control`, ai_test → aiPreflight + aiSummaryProbe | Direct Anthropic, same active narrative model; synthetic ping/summary |
| Appeal wording | `/api/public/fn/appeals`, generate | **No AI call**; deterministic templates, ai=false even when requested |

Source references: src/routes/api/assistant.ts; src/backend/fns/_shared/ai-models.ts; run-audit.server.ts; chart-review.server.ts; admin-control.server.ts; appeals.server.ts; registry.server.ts. Direct default endpoint is api.anthropic.com/v1/messages. Sandbox ANTHROPIC_BASE_URL override is unset and own key is present, checked as booleans/hostname only; no key read or printed. Direct repair/transport retries retain provider/model; summary may fall back to fixed wording, chart failures do not switch to gateway. Gateway-internal routing is not visible in app source. No other application AI call sites found; old legacy edge sources and retirement labels are not execution evidence.

Live active prompt metadata independently read without prompt bodies. Gateway logs returned no requests in November16–23 window; that absence does not prove chat bypasses the gateway. Published deployment parity and configured-key Anthropic organization ownership were not independently verified; no model probes performed.

## Checks

- Final full offline Vitest: **1,340 passed /14 skipped /0 failed**.
- Bun: **6 passed /5 skipped /0 failed**; Python: **13 passed /0 failed**.
- Six synthetic intercepted UI flows (390/1024/1440 × light/dark): hidden enterprise/no request, readiness warnings, cancel then generate, missing-data acknowledgement, existing identity-confirmation dialog and PDF download/readback pass. Interception is not genuine session/access/persistence acceptance.
- Twenty-four final email layouts (four ×three widths ×two schemes): logo loads, no horizontal overflow; representative images inspected. Earlier broken screenshot logo was test interception blocking the image request, not email source; corrected fixture passes naturalWidth>0.
- Both PDF pages rasterized and inspected. Latest preview signal build OK. No manual build/typecheck; no genuine account/hosted download or Gmail/Outlook client test.

## Files and outstanding approvals

Appeal letters/correspondence helpers, shared workbench/contact modal, existing appeals handler, admin layout/shared enterprise page, adjacent rules and regressions updated. Roadmap and project record updated. SQL to run:none. Secrets needed:none. Source population requires a separate approved request; no schema workaround or security bypass added.