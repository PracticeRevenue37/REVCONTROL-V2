# Book a call — first approved slice

Prepared, not applied: full additive SQL `CALL_REQUESTS_PROPOSED_2026-11-10.sql` and data-preserving undo `CALL_REQUESTS_ROLLBACK_2026-11-10.sql`. Separate backup confirmation and SQL go are required before applying. No table, outbox row, CRM record or email created. Existing site unchanged; no publication or flag activation.

Files: typed validation/safe outbound projection `src/lib/call-requests.ts`; twelve rule tests `tests/call-requests.test.ts`; OFF-by-default Product switch catalogue `src/lib/product-operations.ts`; role-isolation expectation `tests/sql/role_isolation_matrix.sql`; proposed SQL/undo; roadmap.

Local tests: 796 Vitest + 6 Bun + 6 Python = 808 passed, four skipped. Changed-file lint initially found a null-character regex issue; replaced with an explicit character check; lint now passes, focused twelve tests pass again, preview build OK. Disposable database matrix/fixed-date golden not run.

Not built yet: shared form/entry points, intake endpoint/Turnstile checks, branded emails, admin Call requests tab, Zoho integration/dispatch, preview delivery and persistence acceptance. These depend on the reviewed database shape and separate SQL approval; do not present the feature as usable.

Recipient: approved plan interprets “revlens wali” as revlensucontrolbilling@gmail.com. Sender unchanged; actual provider/domain/inbox delivery remains unverified. Free message never enters automatic outbound DTOs.

After the remaining implementation and SQL approval: Admin → Product switches → call_requests → enabled, rollout 0%, add only Fiza's TEST-practice UUID to the organisation allow-list, verify with her own authenticator. Signed-out public entry points remain OFF; an organisation allow-list does not enable individual signed-out visitors. No changes made to those settings.

Risk: a database undo cannot recall sent emails or CRM records. Pattern checks cannot guarantee free text contains no PHI; it stays in restricted admin storage. Root architecture-note save was skipped because AGENTS.md is at its size budget; no existing rules were shortened.