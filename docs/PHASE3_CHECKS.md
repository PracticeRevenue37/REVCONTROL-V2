# Phase 3 pre-publication checks — 2026-10-29

## Scope and result

No publication, audit engine SQL/math changes, persistent data mutations, schema migrations, or new secrets. Stripe remains unimplemented/off; organizations.plan remains admin-set through admin_set_org_plan with step-up/audit. Configured secret ANTHROPIC_API_KEY already exists; chart-review.server.ts calls direct https://api.anthropic.com/v1/messages, not the gateway. ANTHROPIC_BASE_URL and ANTHROPIC_REVIEW_MODEL are not listed among configured secrets. Audit Guide is a separate gateway path, not chart review. No chart text or AI request was sent during these checks. Contractual BAA coverage is the owner's previously confirmed direct-account coverage, not newly independently verified.

## Live rollback-only access execution

Executed a live adaptation of supabase-source/tests/rls_test.sql with randomized synthetic IDs, is_test practices, empty signup metadata (no extra signup practices), persisted synthetic auth.sessions and actual SET LOCAL ROLE authenticated/anon. The original file was not executed verbatim: fixed IDs/internal-org conflict reuse and missing persisted sessions make it unsafe/obsolete for this live check. No original test file was changed. Same sensitive-table practice isolation, sales PHI denial, coder assigned/unassigned checks, anonymous denial and intentional admin access were exercised. All synthetic INSERT/UPDATE activity ran inside one call per BEGIN/ROLLBACK transaction. No test engine was invoked.

Primary transaction: 104 PASS, zero FAIL. Supplemental coder negative case PASS. Supplemental isolated group/partner cases PASS: delegated accounts have only a separate synthetic staff-home profile, neither child practice profile; both children have private rows; group reads A+B summaries; partner reads A only and is rejected from B; both have zero private rows in A and B. The staff home is internal, not a third child practice. Cleanup probes returned zero remaining Phase 3 practice rows and zero synthetic prompt rows.

API database checks prove own-tenant summary projection and PDF ticket/key/report binding, with cross-tenant rejection. The actual TypeScript handler's organization rejection, credential expiry/revocation/scope and own-report readback passed mocked unit tests. **An authentic HTTP API call with a live key was not exercised**: uncommitted rollback fixtures cannot be seen by a separate app connection. Do not represent SQL service-role projections or mocked handler tests as live HTTP-key authentication.

Prompt promotion: live prompt_quality_gate enabled and latest qa_promotion_guard inspected. New synthetic chart_review prompt with no regression rejected activation; immutable task/body rule rejected bypass; both rolled back. Live prompt_regressions count is zero. Trigger requires latest matching prompt/model fingerprint, fixed fixture hash, exact-procedure-v2 scorer, complete status, positive sample counts, zero failed cases, E/M >=90% and procedures >=95%. Trusted runner remains unimplemented and browser roles cannot write certifications; no new chart prompt can promote today. Existing active prompt is grandfathered. Service/database administrators are a privileged trust boundary, not an ordinary promotion route.

36 focused tests passed: qa-quality.test.ts (10), enterprise-api.test.ts (8), enterprise.test.ts (14), product-operations.test.ts (4). Automatic build log: build OK. No visual/UI changes required; no new accessibility claims.

## Unpublished inventory and existing-practice impact

Documented unpublished app workstreams: claim scrubber (intake/worklist/corrections/risk/exports), payer contracts (setup/expected-allowance traces/variance/health), coder QA (evidence/keyboard/timing/SLA/learning/promotion lock), enterprise (groups/partners/branding/key/API/OpenAPI), product operations (flags/status/incidents/report versions/What's new/feedback). Source mirrors 0053–0079 are documented already applied to the live database; do not reapply. App deployment parity was not independently inspected. Earlier SQL behavior can already be live before app publication.

Publishing exposes new practice navigation and eligible pages. Report history, status_page, release_notes and feedback default On/100% (live feature_flags has zero saved rows); billing defaults Off. Earlier scrubber/contracts/enterprise features are not retroactively flag-wrapped. Partner branding needs actual configured memberships/client branding. SAML setup/SSO-only/domain activation/webhook delivery stay blocked. Trusted AI evidence generation/regression certification stays blocked. Contract locality coverage and authentic UI/real email/PDF/complete WCAG acceptance remain unverified. Existing published payloads stay unchanged; entered applicable contracts affect future audit/rerun expectations, with the earlier no-contract baseline preserved. No current plan or feature setting was altered in this check.

Requested prompt-number mappings 8 and 10 could not be verified from source/history; this report uses feature names rather than inventing an authoritative mapping. User identified 12 as chart QA and 14 as enterprise/access; history identifies 15 as billing/product operations.

## SQL / secrets / files

SQL to apply: none. Checks rolled back; no migration added. Secrets to add: none for existing chart path (ANTHROPIC_API_KEY already configured). Files changed this task: roadmap.md, docs/PHASE3_CHECKS.md; persistent billing preference updated. Existing application, engine and original SQL test files unchanged.

## Per-case primary live results

| Case                                                         | Result |
| ------------------------------------------------------------ | ------ |
| admin: intentional access retained                           | PASS   |
| admin: persisted session                                     | PASS   |
| anonymous: chart_notes blocked [synthetic practice]          | PASS   |
| anonymous: chart_notes blocked [synthetic practice]          | PASS   |
| anonymous: claim_lines blocked [synthetic practice]          | PASS   |
| anonymous: claim_lines blocked [synthetic practice]          | PASS   |
| anonymous: claims blocked [synthetic practice]               | PASS   |
| anonymous: claims blocked [synthetic practice]               | PASS   |
| anonymous: files blocked [synthetic practice]                | PASS   |
| anonymous: files blocked [synthetic practice]                | PASS   |
| anonymous: findings blocked [synthetic practice]             | PASS   |
| anonymous: findings blocked [synthetic practice]             | PASS   |
| anonymous: organizations blocked [synthetic practice]        | PASS   |
| anonymous: organizations blocked [synthetic practice]        | PASS   |
| anonymous: remits blocked [synthetic practice]               | PASS   |
| anonymous: remits blocked [synthetic practice]               | PASS   |
| anonymous: reports blocked [synthetic practice]              | PASS   |
| anonymous: reports blocked [synthetic practice]              | PASS   |
| anonymous: sample_encounters blocked [synthetic practice]    | PASS   |
| anonymous: sample_encounters blocked [synthetic practice]    | PASS   |
| API projection: wrong-tenant report excluded                 | PASS   |
| API ticket: key cannot read other practice                   | PASS   |
| API ticket: other practice report denied                     | PASS   |
| API ticket: own report accepted                              | PASS   |
| coder: assigned encounter visible                            | PASS   |
| coder: persisted session                                     | PASS   |
| cross-practice report ID: group_admin                        | PASS   |
| cross-practice report ID: partner_admin                      | PASS   |
| draft summary excluded                                       | PASS   |
| group_admin: delegated child PHI chart_notes blocked         | PASS   |
| group_admin: delegated child PHI claim_lines blocked         | PASS   |
| group_admin: delegated child PHI claims blocked              | PASS   |
| group_admin: delegated child PHI files blocked               | PASS   |
| group_admin: delegated child PHI findings blocked            | PASS   |
| group_admin: delegated child PHI remits blocked              | PASS   |
| group_admin: delegated child PHI reports blocked             | PASS   |
| group_admin: delegated child PHI sample_encounters blocked   | PASS   |
| group_admin: delegation does not grant PHI                   | PASS   |
| group_admin: persisted session                               | PASS   |
| group: two published practice summaries 300/30               | PASS   |
| group: unrelated partner denied                              | PASS   |
| held summary excluded                                        | PASS   |
| member: cross-practice chart_notes blocked                   | PASS   |
| member: cross-practice claim_lines blocked                   | PASS   |
| member: cross-practice claims blocked                        | PASS   |
| member: cross-practice files blocked                         | PASS   |
| member: cross-practice findings blocked                      | PASS   |
| member: cross-practice organizations blocked                 | PASS   |
| member: cross-practice remits blocked                        | PASS   |
| member: cross-practice reports blocked                       | PASS   |
| member: cross-practice sample_encounters blocked             | PASS   |
| member: own practice visible                                 | PASS   |
| member: persisted session                                    | PASS   |
| owner_a: cross-practice chart_notes blocked                  | PASS   |
| owner_a: cross-practice claim_lines blocked                  | PASS   |
| owner_a: cross-practice claims blocked                       | PASS   |
| owner_a: cross-practice files blocked                        | PASS   |
| owner_a: cross-practice findings blocked                     | PASS   |
| owner_a: cross-practice organizations blocked                | PASS   |
| owner_a: cross-practice remits blocked                       | PASS   |
| owner_a: cross-practice reports blocked                      | PASS   |
| owner_a: cross-practice sample_encounters blocked            | PASS   |
| owner_a: own practice visible                                | PASS   |
| owner_a: persisted session                                   | PASS   |
| owner_b: cross-practice chart_notes blocked                  | PASS   |
| owner_b: cross-practice claim_lines blocked                  | PASS   |
| owner_b: cross-practice claims blocked                       | PASS   |
| owner_b: cross-practice files blocked                        | PASS   |
| owner_b: cross-practice findings blocked                     | PASS   |
| owner_b: cross-practice organizations blocked                | PASS   |
| owner_b: cross-practice remits blocked                       | PASS   |
| owner_b: cross-practice reports blocked                      | PASS   |
| owner_b: cross-practice sample_encounters blocked            | PASS   |
| owner_b: own practice visible                                | PASS   |
| owner_b: persisted session                                   | PASS   |
| partner_admin: delegated child PHI chart_notes blocked       | PASS   |
| partner_admin: delegated child PHI claim_lines blocked       | PASS   |
| partner_admin: delegated child PHI claims blocked            | PASS   |
| partner_admin: delegated child PHI files blocked             | PASS   |
| partner_admin: delegated child PHI findings blocked          | PASS   |
| partner_admin: delegated child PHI remits blocked            | PASS   |
| partner_admin: delegated child PHI reports blocked           | PASS   |
| partner_admin: delegated child PHI sample_encounters blocked | PASS   |
| partner_admin: delegation does not grant PHI                 | PASS   |
| partner_admin: persisted session                             | PASS   |
| partner: own client A only                                   | PASS   |
| partner: unrelated group denied                              | PASS   |
| safe summary: group_admin                                    | PASS   |
| safe summary: partner_admin                                  | PASS   |
| sales: assigned lead visible                                 | PASS   |
| sales: assigned published report visible                     | PASS   |
| sales: persisted session                                     | PASS   |
| sales: PHI chart_notes blocked                               | PASS   |
| sales: PHI claim_lines blocked                               | PASS   |
| sales: PHI claims blocked                                    | PASS   |
| sales: PHI files blocked                                     | PASS   |
| sales: PHI findings blocked                                  | PASS   |
| sales: PHI remits blocked                                    | PASS   |
| secret table blocked: enterprise_pdf_links                   | PASS   |
| secret table blocked: enterprise_webhook_deliveries          | PASS   |
| secret table blocked: enterprise_webhook_events              | PASS   |
| secret table blocked: enterprise_webhooks                    | PASS   |
| secret table blocked: organization_api_keys                  | PASS   |
| withdrawn summary excluded                                   | PASS   |

## Supplemental cases

| Case                                                                                   | Result |
| -------------------------------------------------------------------------------------- | ------ |
| Coder: unassigned organizations, encounters, notes, claim lines, reports denied        | PASS   |
| Isolated group: A+B summaries, no private rows in either practice                      | PASS   |
| Isolated partner: only A summary; B summary denied; no private rows in either practice | PASS   |
| New chart prompt without regression cannot activate                                    | PASS   |
| Prompt task mutation cannot bypass activation gate                                     | PASS   |
