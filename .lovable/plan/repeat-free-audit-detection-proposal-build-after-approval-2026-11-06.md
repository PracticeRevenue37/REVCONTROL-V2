# Repeat free audit detection (proposal — build after approval)

No face, ID-photo or biometric checks. Matching uses business identity and one-way hashes only.

## What practices will notice

- Nothing, normally. A free audit only waits when it looks like a repeat. The practice then sees: "Your audit is being reviewed by our team — we'll email you shortly." No accusation, no reason shown.
- Paid (Monitoring) practices, internal and TEST practices are never checked.

## Rules

**Hard rules (hold the audit for review):**

1. **Group NPI:** another practice already had a free audit with the same group NPI in the last 12 months.
2. **Tax ID:** same Tax ID last 4 **and** a closely similar practice name (normalised: lower-case, no punctuation or "LLC/PC/PLLC/MD") in the last 12 months. Last 4 alone is too weak (1 in 10,000), so it never holds by itself.
3. **Provider NPIs:** at least half of the uploaded rendering-provider NPIs (minimum 2) appear in another practice's free audit in the last 12 months.
4. **Claim data hash:** at least 10 uploaded claim lines match another practice's lines by hash (date of service + CPT + charge + payer claim number, keyed hash — no patient name, DOB or member ID).

**Signals only (shown to admins, never hold on their own):** same email domain (ignoring gmail/outlook/yahoo etc.), same phone, same sign-up IP within 30 days. They raise a hold only when combined with a hard rule? No — they never hold; they just appear on the review card.

## Where the hold happens

- When the free audit is started (the database step that queues it), after files are read. If a hard rule matches, the audit goes to a new state "held — possible repeat free audit" instead of queued. The server decides; the screen cannot skip it.
- Uploads themselves are not blocked, so no data is lost.

## Admin screen

- New "Repeat free audits" page in the Control Center: list of held audits with the matching rule(s), the other practice (name only, link), match strength (e.g. "8 of 9 NPIs", "214 claim lines") and the signals.
- **Approve** → audit continues normally. **Reject** → audit cancelled with reason "duplicate free audit"; practice gets a neutral email offering Monitoring.
- Both need a fresh authenticator code and a reason, and are written to the activity log. No patient data shown.

## Technical details

- New table `free_audit_fingerprints` (org_id, run_id, kind: group_npi | tax_name | provider_npi | claim_hash, value_hash, created_at). Values are HMAC-SHA256 with a new server secret `MATCH_HASH_KEY` (claim and tax/name) — NPIs are public, hashed anyway for uniformity. Index on (kind, value_hash). RLS: no practice access; admin via RPC only.
- New table `free_audit_reviews` (run_id, matched_org_id, rules jsonb, signals jsonb, status pending/approved/rejected, decided_by, decided_at, reason). Admin-only RLS.
- `audit_runs.status` gets no new enum value; hold uses existing `draft` + a `repeat_review_held_at` column (additive), so engine SQL and audit math are untouched.
- Phone: from organisation/profile contact if stored; IP: existing `signup_attempts.ip_hash` needs an `org_id` link (additive column) — otherwise the IP signal is unavailable and shown as such.
- Fingerprints written when a free audit is queued; kept 12 months, then deleted by existing maintenance.
- Feature flag `repeat_free_audit_check` (default off until you approve go-live).
- One migration (next number, source copy mirrored), extend `tests/sql/role_isolation_matrix.sql`, new tests: same group NPI → held; Tax last4 alone → not held; last4 + similar name → held; 2-of-3 NPIs → held; 10 matching claim hashes → held; signals alone → not held; paid/TEST practice → never held; approve/reject logged and need fresh code.

## Not included

- No automatic rejection, no blocking at sign-up, no checks on paid plans.
- Name similarity is simple normalisation, not fuzzy matching (can upgrade later).

## Questions

1. Claim-hash threshold of 10 lines and NPI threshold of half (min 2) — OK?
2. Should "Reject" email the practice, or stay silent?
