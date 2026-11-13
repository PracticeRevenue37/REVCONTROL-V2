# Partial status, retention dry-run line, activity reporter (code only)

No database changes, no publishing, no change to how audits finish or to audit math.

## 1. "Partial" label (screen only)
- New helper `src/lib/run-partial.ts`: given a run status and its checks, returns
  "Partial: X of Y checks finished; <check> failed" when the run is failed and at least one other check finished; otherwise nothing. Several failed checks are listed by name ("Denials, NCCI failed").
- Shown where failed runs appear today: practice Run status page, Audits list, and admin Organization detail runs table. The existing admin single-check "Rerun" button stays exactly as is.
- Status stays the word "Failed" underneath; only the extra line is added.

## 2. Retention dry-run line
- In the existing daily job, after the held-purge loop, always write one audit log line: action `retention_dry_run`, entity `retention`, system organization, with due / held / purged=0 counts in the action text (same pattern as LEIE count lines). No organization names, no patient data.
- A failed write records a fixed error code in the job result; it does not stop the rest of the daily job. Purging stays held.

## 3. Activity reporter
- New `src/lib/activity-reporter.ts` started by the existing sign-in provider while signed in.
- Counts only trusted click, touch, key press, typing and user-started page changes (link click / back-forward). Never timers, polling, mouse movement, scrolling, tab switching or token refresh.
- At most one call a minute, shared across tabs through a timestamp in local storage; no timer flushes pending activity.
- Calls `security_note_activity`. If the function does not exist yet (or any other error), it stays silent. Only the exact "Please sign in again." refusal signs the person out with that message.
- Not changed: the existing on-screen idle timer (which today also counts mouse movement and scrolling) and its warnings. Say if you want that aligned too.

## Tests
- `tests/run-partial.test.ts`: 11 of 13 with one failed; two failed; all failed (no Partial); not failed (no Partial).
- `tests/retention-dry-run.test.ts`: one line written with due/held/purged=0, no org ids in text; write failure doesn't throw.
- `tests/activity-reporter.test.ts`: untrusted and mouse-move events ignored; second input within 60 s (also from another tab) sends nothing; missing function silent; "Please sign in again." signs out with that message.
