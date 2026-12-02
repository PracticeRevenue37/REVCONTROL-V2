# Payer deadlines: diagnosis and verification

## What was actually observed
- Fiza's captured practice queries returned HTTP 200 with eight Test organizations, including Az Family Health; they were not empty. Her captured context was admin/aal2.
- The published settings bundle uses the same code as Preview: `PayerDeadlines` reads organizations directly, then calls `changes_0186_enabled(p_org)` and reads that organization's payers. It does not call an admin list RPC to populate either dropdown.
- The shared Select discarded empty-value option labels. The screen supplied `['', 'Choose practice']` / `['', 'Choose payer']`, leaving blank unselected controls although options existed. Reproduced visually before the fix.
- Read-only database checks: SELECT grants on organizations/payers/engine_settings present; existing membership and session policies intact; authenticated EXECUTE on both gate and save RPC present. No permission or SQL change is justified by this evidence.
- Az Family Health is Test and has **nine stored payer rows**, not seven: all seven requested names plus `Medicare` and `Patient (self-pay balance)`. No rows were deleted, merged, or reclassified. `Cigna` becomes `CIGNA` only in this screen's display.

## Calls retained
1. Practices: `organizations.select('id,name').eq('is_test', true).order('name')`.
2. Payer authorization: `changes_0186_enabled({p_org})`; refusal prevents payer loading.
3. Payers: `payers.select('id,name').eq('org_id', orgId).order('name')`.
4. Saved deadlines: `engine_settings` read for the selected payer's existing filing/appeal keys.
5. Save: **`admin_set_payer_deadlines_0186(p_payer, p_filing_days, p_appeal_days)`**, unchanged authenticator-only step-up, admin/Test gate, bounds and activity logging.

## Rule and sibling audit
An unselected dropdown must show its existing choice/filter label, allow selection, and permit clearing without changing permissions or stored values.
- Payer deadlines: fixed explicit prompts, accessible names, disabled/empty states, readable load failures and retries.
- Shared `Field.Select` and Radix Select: read both implementations; shared empty option now maps to the reserved empty item. Explicit placeholders retain precedence and empty selection still emits `''`.
- Practice/admin Adjustments: read both payer/provider filters in `AdjustmentsLog`; they shared the discarded `All payers` / `All providers` options. Fixed through the shared selector, with no query change.
- Support assigned-owner selector: read `SupportDesk` staff editing; `Unassigned` had the same issue. Fixed through the shared selector; no ticket reassignment or writes.
- Organizations status, Contracts payer, Recovery status: inspected their explicit placeholder declarations, which already follow the rule; left unchanged.
- Appeals evidence/category/status selectors: inspected declarations; use nonempty option keys and do not share this defect.
- `admin_set_payer_deadlines_0186`, `changes_0186_enabled`, membership/session functions: read live definitions. These do not render dropdown labels; unchanged. No background job needs this presentation fix.

## Verification
- Full Vitest: **225 files passed; 1,689 tests passed, 14 skipped, 0 failed**. Includes Az golden **9/9**.
- Exact retained browser regression copied to `/tmp/browser/payer-deadlines/final_check.py` and executed: **8/8** synthetic cases at 390/1024/1198/1440, light/dark; 1198 uses 676px height. All seven requested payer labels present; selection, clearing, cross-practice switching, read/gate refusals and retries, and authenticator-protected save/readback passed. No hosted writes or runtime page errors. Expected intercepted 403s are intentional test cases.
- The same script's project-directory invocation encountered blank startup; the byte-identical `/tmp` execution passed all eight cases. This is not a genuine account acceptance test.
- Preview build log reports OK. No SQL, secrets, audit math, RLS, settings or historical records changed. Nothing published.

## Preview check for Fiza
Open Settings → Audit engine → Payer deadlines. Practice should say Choose practice; open it and select Az Family Health. Payer should then say Choose payer and contain all seven requested names (plus the two existing additional rows). Select a payer: Save becomes available once saved deadlines load; saving still requires an authenticator code. Changing practice must clear the payer. Please report if the **opened** menu, rather than its unselected label, remains empty; current telemetry did not reproduce an empty-data failure in your genuine session.