# 0186 — eight code changes, 2 December 2026

No publication, undo, schema change, audit execution or hosted fixture writes in this build. Real uploads remain OFF. Existing engine math, report figures, policies and retained BAA PDFs are unchanged. No new secret needed.

## Actual verification
- Vitest: 225 files; 1,686 passed, 14 skipped, zero failed.
- Bun: 6 passed, 5 skipped, zero failed. The skipped engine tests need a disposable database; no hosted engine execution was substituted.
- Python: 13 passed, zero failed.
- Separate Az offline golden: all 9 passed; single-source golden: all 3 passed.
- Az inputs remain 1,147 claims / 2,022 lines / $252,315 billed / $102,189.95 paid / 139 denied (110 full, 29 partial); corrected A/R $43,357.90; rejection 69/11/58/53/5.78/6.02. Saved-report zero-underpayment and $12,747.33 opportunity regression passes.
- Synthetic browser: 12 admin/owner cases, 390/1024/1440, light/dark, with intercepted actions only. Evidence save/review, own-letter edit, adjustment reversal, recovery query-preserving redirect, volume save and roster entry exercised. Screenshots inspected; no page errors or horizontal overflow. This does NOT verify hosted persistence or authorization.
- Preview build: OK.

## Live access checks: actual limits
Read-only catalog checks verified 10 new authenticated-only client RPCs and 6 service-only helpers/roster RPCs. The new review table has RLS and FORCE RLS, authenticated SELECT only, no authenticated INSERT/UPDATE/DELETE, and no anon SELECT.

Fiza authorized live rollback-only synthetic probes. They were NOT executed: the supplied query tool accepts SELECT only, the row-change tool accepts standalone INSERT/UPDATE/DELETE only, and the sandbox connection cannot execute these functions/role-switch fixture writes. No permitted privileged transaction-only runner is available. Do not use a migration, a wrapper to evade the SELECT boundary, or grant privileges to the sandbox role. No records were committed or fixture identities changed. The disposable full role matrix remains blocked independently. Added new RPC/ACL probes to its existing CI file.

## Preview checklist — use Test organizations and synthetic records only
1. **Fee schedule text:** Practice → Upload center → Templates → Fee schedule; also Practice setup → Upload. See Excel/CSV contracted rates, no full payer contract required; no PDF promise.
2. **Denied-claim guidance:** Staff → Appeals → choose Test practice → All. Expired, unstarted and no-template denied rows remain visible. Click **Verify evidence**; dates may be blank, proof/waiver have Unknown/Present/Absent. Save and reload. One action/reason per row: Appeal, Corrected claim, Adjustment required, Bill patient or Needs review. Estimates retain their legacy cohort.
3. **Claims address:** Test practice → Claims, or open `/app/recovery?status=open`. Redirect once to `/app/claims-recovery?status=open`; Claims page unchanged and original plan gate retained. `/app/claims` still opens Claim scrubber. Real practice keeps its legacy recovery URL.
4. **Certified review:** Staff → Appeals → Test practice → a prepared letter → **Review letter**. Reload; the exact certified label appears only for an explicit active internal reviewer with BOTH recorded certifications. Editing letter wording/category/attachments removes that review. Ordinary creation does not certify it.
5. **Practice letters:** Test practice → **Appeal letters**. Only its own prepared letters appear, no staff management controls. **Edit draft letter** → save → reopen; sent letters are read-only. Download after identity verification and payer/contact confirmation. Page-one dispute box has patient, claim, DOS, payer, denied amount, reason and statement. One/two pages succeed; oversized letter/ZIP is refused with **Shorten to 2 pages**, never truncated. Existing five templates remain.
6. **Adjustments and payer deadlines:** Test practice → Adjustments. Filter month/payer/provider/CARC/flagged; Next/Previous pages preserve full server totals. Unknown posting date/poster/reason/deadlines stay Unknown and unknown dates form a separate cohort. PR/OA-23 are excluded; CO-253 and in-schedule CO-45 have no wrong-writeoff warning. **Mark for reversal** saves only the selected CAS corrective action; no money posting changes. Admin → Settings → **Audit engine → Payer deadlines** → Test practice/payer: absent values show Unknown. Enter verified days 1–3660, save after fresh authenticator proof, reload and check activity log. **Unknown** explicitly clears the selected value. Do not invent deadlines to make warnings pass.
7. **New Test BAA:** Practice → Settings/Practice setup → BAA for a synthetic Test organization that has NOT signed the current version. Enter owner first/last, provider first/last and every staff first/last, or explicitly declare no staff. Scroll/read/consent → I Agree. Signing must succeed and retained BAA download must still work. Existing signatures/PDFs are not regenerated; real organizations keep the prior form.
8. **Patient volume:** Beside BAA, independently enter monthly/yearly patient counts → **Save profile**. Reload and verify the same values on Profile and Practice setup. Changing monthly must not derive yearly. Neither value appears in legal BAA text or agreement evidence.

## Files / risks
Changes are limited to the shared denial/adjustment/BAA/plan helpers, Appeals/Adjustments/BAA/Profile screens, admin Engine settings, portal navigation/recovery and letters routes, protected appeals/BAA/parser service handlers, Product flags, focused tests and the role-matrix inventory. Root architecture budget was full; the Test-gate rule is recorded in src/lib/AGENTS.md.

Release remains HELD for Fiza's genuine Preview checks. Hosted saves, actual roster acceptance, staff access and protected PDF readback are not verified by synthetic interception; no publication claim is made.
