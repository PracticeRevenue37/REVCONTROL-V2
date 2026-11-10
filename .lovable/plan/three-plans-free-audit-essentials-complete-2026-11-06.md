# Three plans: Free Audit, Essentials, Complete

Audit math, findings and published reports stay unchanged. Plans only decide what a practice can open and use. Mock-up screens: plans-mockup.png in Files.

## Feature table

| Feature                                                 | Free Audit                              | Essentials                  | Complete                   | Today                                     |
| ------------------------------------------------------- | --------------------------------------- | --------------------------- | -------------------------- | ----------------------------------------- |
| Tier 1 audit                                            | 1 per 12 months + repeat-practice check | Yes                         | Yes                        | Exists (repeat check built, switched off) |
| Revenue opportunity, area totals, data quality score    | Yes                                     | Yes                         | Yes                        | Exists                                    |
| Top 3 findings in full                                  | Yes                                     | All in full                 | All in full                | New trimming                              |
| Other findings                                          | Title + $ only, locked                  | Full                        | Full                       | New trimming                              |
| Compliance risks (exclusions, high/critical compliance) | Always full                             | Full                        | Full                       | New rule                                  |
| Claim-level appendix, CSV/PDF exports                   | Locked                                  | Yes                         | Yes                        | Exists, ungated today                     |
| 90-day re-audit                                         | Locked                                  | Yes                         | Yes                        | Partial                                   |
| Appeals workbench + letters                             | Locked                                  | Monthly limit (admin)       | Unlimited*                 | Exists                                    |
| Claim scrubber                                          | Locked                                  | Monthly claim limit (admin) | Unlimited*                 | Exists                                    |
| Monthly OIG/SAM staff screening                         | Locked                                  | Yes                         | Yes                        | Partial (only with an audit)              |
| Monthly monitoring, trends, alerts                      | Locked                                  | Locked                      | Yes                        | Exists                                    |
| Recovery ledger + recovered-vs-fee view                 | Locked                                  | Locked                      | Yes                        | Exists                                    |
| Payer contracts / underpayments                         | Locked                                  | Locked                      | Yes                        | Exists                                    |
| Tier 2 chart review                                     | Locked                                  | Locked                      | Charts per quarter (admin) | Exists                                    |
| Provider scorecards + education log                     | Locked                                  | Locked                      | Yes                        | Partial (no education log screen)         |
| Automatic data connections                              | Locked                                  | Locked                      | Yes                        | Partial (SFTP only)                       |
| Annual compliance report                                | Locked                                  | Locked                      | Yes                        | Missing                                   |
| Users                                                   | 1                                       | 3                           | Unlimited*                 | No seat limit today                       |
| Audit Guide chat                                        | Daily limit                             | Daily limit                 | Daily limit                | Exists (hourly count)                     |
| Support                                                 | Help & support                          | Help & support              | Priority                   | Exists (no priority flag)                 |

*"Unlimited" is the default; every number and every feature-to-plan tick is an admin setting.

Items marked Partial/Missing get a locked "Coming soon" entry on Complete/Essentials and are built in later steps (not in this build). The pricing page marks them "Coming soon" so the public site stays accurate.

## Screens

1. **Public pricing page** (/pricing): three cards side by side, prices "Contact us" until set, "Start free audit" and "Talk to us" buttons, plus the full comparison table below the cards.
2. **Locked items in the portal**: locked findings show title + amount with "Unlock with Essentials"; locked pages show a dark card "X is part of Complete", "Your data is kept — nothing is deleted", "Talk to us" (creates the existing Zoho sales task). Replaces today's single "Unlock more" card.
3. **Admin → Plans & limits**: one table per plan for price text, users, appeal letters/month, scrubber claims/month, Tier 2 charts/quarter, Audit Guide messages/day, and a tick grid of which feature belongs to which plan. Saving needs an authenticator code + reason, and is logged.
4. **Admin → practice page**: the plan selector gains Free Audit / Essentials / Complete (code + reason, logged), as today.

## Rules

- **Server enforcement**: the existing database gate checks the practice's plan against the admin feature grid for every protected page and service; limits are counted on the server (letters, scrubber claims, Tier 2 charts, users at invite time, chat messages). Free practices receive a trimmed report from the database; full details are never sent to their browser.
- **Upgrade**: unlocks at once (full report already saved, nothing rerun). **Downgrade**: features lock, all data kept, nothing deleted; background jobs keep recording so history is complete on re-upgrade. Over-limit users on downgrade keep access read-only until the owner removes seats (proposal).
- **Staff and TEST practices**: staff always see everything; TEST practices follow their set plan.
- **Stripe stays off**; plans are set by hand by admin until company details are ready.
- **Existing "Monitoring" practices map to Complete** (Monitoring today already includes monitoring, recovery, contracts and connections). Only one practice is on Monitoring (Summit TEST); the four others are Free.
- **Isolation matrix**: new probes show a Free practice can't read Essentials/Complete data or call their functions, and an Essentials practice can't reach Complete ones.

## Technical

- One migration (next number, mirrored source copy): additive `organizations.plan` values `free | essentials | complete` with `monitoring` backfilled to `complete` (old value kept accepted for the live site until publish); `plan_settings` table (plan, price_label, limits jsonb) and `plan_features` (feature_key, plan) with admin-only writes via a step-up RPC and audit log, readable by everyone for the pricing page; `plan_allows(org, feature)` helper used by `plan_pre_request` and the service guard; usage counters reuse existing rows (appeals, scrub_claims, sample_encounters, profiles, assistant_usage).
- `report_payload_for_viewer` RPC returns the trimmed payload for Free; direct report reads by Free practices are blocked by RLS.
- `src/lib/plans.ts` becomes the single list of feature keys + paths, kept in step with the database (tests/plans.test.ts).
- Tests: Free gets no details outside top 3 and no appendix; compliance always full; second free audit in 12 months refused; Essentials limit N allowed / N+1 refused; Complete-only service refused for Essentials; downgrade keeps rows; admin changes need code + reason and are logged; role isolation matrix extended.

## Questions

1. Downgrade with too many users: read-only until seats are removed, or lock the newest users?
2. Should the 90-day re-audit count against Essentials' audits (one extra free re-run), or be unlimited re-runs?
3. Audit Guide default daily limits (20 / 100 / 200) — OK?
