# Health check follow-up: findings and proposed fixes (nothing applied)

## 1. Audit-chain "alert": a false alarm, and my earlier report was wrong
- The rows dated 4–10 Dec are not alerts. They are the daily "already checked today" markers (detail: "daily verification") that the nightly check writes before it runs. Markers exist for every day, including 1–3 Dec.
- A broken chain would also write a security event "audit_chain_broken" and send an admin alert. None exist in the last 10 days.
- So no first failing entry exists to report. I couldn't run the check myself, because it is limited to admins and the server and correctly refused my read-only account.
- Not linked to the 4 Dec audit.

Proposed fix (small, optional): record the nightly result ("valid" or "broken", plus the number of entries checked) in that marker's detail, so the health check can read the outcome instead of guessing. This is code only, with no data or schema changes.

## 2. Failed audit step on 4 Dec 16:31 (internal test practice)
- The failed step is the final "publish report" step. It failed 3 times between 16:31 and 16:35. All 12 checks before it had finished: 11 done, 1 skipped.
- Underlying database error: not available. The app keeps only the fixed code DATABASE_OPERATION_FAILED, and the database logs for 16:30–16:36 hold no error lines (possibly past log retention). I can't confirm the exact error from here.
- Outcome: the run is now "complete", and report version 1 was published at 16:49, about 14 minutes later, through the recovery or admin path. This matches the "slow engine" alert for the same audit.
- Rerun safe? Yes, but it isn't needed. The publish step skips itself when a newer report version already exists, so a rerun would make no change and create no duplicate report.

Proposed fix: when the publish step fails, keep the database's 5-character error code (a code only, never text or values) next to the fixed code, so the next failure shows its cause.

## 3. Turnstile "timeout"
- Exact code: "timeout". This is not a Cloudflare server code such as timeout-or-duplicate. It comes from the widget in the visitor's browser: the challenge was never completed in time (tab left idle, network or VPN, blocked script). No token was produced, so no server check happened.
- Counts: 65 since 30 Nov. In the last 7 days: 3 Dec 4, 4 Dec 8, 7 Dec 1, 8 Dec 4, 9 Dec 4. All on revcontrolai.com.
- Flow, number of people, and later sign-ins: can't be told. The report deliberately stores only the code and the website address (no page, IP, email or user). Every widget failure also retries once, so one visitor can make 2 rows; 21 rows means roughly 11–21 page views.
- In the same 10 days: 64 successful sign-ins from 10 accounts and only 2 failed logins. Nothing points to people being locked out.
- Double verification: none by design. Our own check runs only while the sign-in service is not enforcing CAPTCHA (checked and cached for 5 minutes); otherwise the token is passed on unverified. Small edge case: for up to 5 minutes after CAPTCHA is switched on in the sign-in service, a token could be checked twice and the second check would fail. This is not linked to the timeouts.

Proposed fix: add the page type (sign-up, login, sign-in link, reset or invite) as a fixed word to the failure report, plus a per-browser random ID kept only for the session, so counts per person and the flow become visible with no personal data. Optionally, use the widget's "interaction-only" appearance and reset on timeout without logging the first silent retry.

## Technical details
- Nightly check: src/backend/fns/_shared/alerts.server.ts verifyAuditChainDaily (claim marker, then verify_audit_integrity).
- Publish step: src/backend/fns/audit-worker.server.ts (_publish) and run-audit.server.ts publishQueued (idempotent on base_version).
- Turnstile report: src/components/Turnstile.tsx reportFailure and src/routes/api/public/turnstile-config.ts POST; verification: src/lib/turnstile.server.ts authTurnstileOk / authCaptchaEnforced.
- All the proposed fixes are code only: no migrations, no data changes, no audit math.
