# PDF and Turnstile fixes
Files: src/components/report-rcm/Report.tsx, report.css; src/lib/report-wording.ts, report-to-rcm.ts; src/components/Turnstile.tsx; tests/report-print-limits.test.ts; roadmap.md.

Verdict header shares protected column styling; singular corrections apply during rendering only; Appendix B selects top25 descending variance without mutating source/full CSV; GRADE D uses a nonbreaking space; Turnstile retry auto retains existing token/reset handling.

Synthetic browser PDF:15 pages, none blank, exactly25 masked appendix rows from755, no singleton plural; visual pages3/9/15 checked; grade screenshots390/1024/1440. Intercepted widget confirms auto retry option, callback token and expiry clearing. Real Summit PDF/auth not exercised. Synthetic browser script/screenshots in /tmp/browser/pdf-small; these temporary assets are not source deliverables.

Focused9PASS. Correctly separated Vitest900PASS/14SKIP/2FAIL (existing missing source migration mirror150vs151); Bun6PASS/5SKIP/0FAIL (golden staging unavailable). Preview buildOK. No unrelated mirror repair, migration, engine math, amount change, reload or publication.

Appeals readonly Nov12: one expired open row contributes57.00 expected x50%=28.50 to screen1952.27. The row's claim line is in the latest Nov6 recoverable finding evidence. That report's2071.47 is a frozen audit-time result; deadline valid then, expired now. Generate/regenerate eligibility ignores deadline; installed appeal_start also lacks deadline check. No Appeals behavior changed.
