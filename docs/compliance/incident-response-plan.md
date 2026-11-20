# RevControl incident response plan

**Draft for counsel review** · 20 November 2026. Incident commander, privacy/security leads and deputies: appointment required.

## Prepare and detect

Maintain a restricted contact/escalation list for company officers, counsel, hosting, database/storage, AI, mail and error tracking vendors. Inventory releases, credentials, data flow, backups/object manifests and recovery keys. Verify Admin alert access and routing before launch; today the nine-kind v2 feed definition is preserved but signed-in feed/receipt acceptance remains incomplete.

Detect using fixed-code application errors, queue outcomes, private security events, vendor signals and hash-chain verification. Do not paste logs containing PHI or credentials into chat or source control. Pattern scrubbing reduces risk but cannot guarantee all sensitive text is absent.

## Triage and containment

1. Open a restricted incident record with UTC detection/discovery times, severity, owner, affected release and scope. Record facts separately from hypotheses.
2. Critical examples: tenant disclosure, exposed secrets/raw uploads, suspected unauthorized AI disclosure, lost signed evidence or audit-chain break. Queue lag or provider failure may be operational rather than a breach; escalate if data integrity or disclosure is uncertain.
3. Use existing verified Admin actions for account lock/revocation and sensitive changes; preserve step-up and hash-chain logging. Keep uploads OFF. Disable only the affected feature/vendor path with an approved change; do not alter the locked engines, policies or golden inputs to hide symptoms.
4. Preserve relevant database rows, storage bytes/metadata, release/configuration fingerprints, provider evidence and encrypted key versions. Do not purge/clean synthetic or real evidence during investigation. Restrict access rather than overwriting the source.

## Investigation, eradication and recovery

- Identify the first affected time, authorized/unauthorized actors, tenant scope, rows/objects, outbound channels and whether information was actually acquired. Scrubbed application logs alone may not resolve this.
- Obtain counsel-directed preservation and notification decisions using `breach-notification-plan.md`. Avoid sending PHI via ordinary email.
- Reproduce in an isolated synthetic environment; fix the root boundary, test allowed controls and denied access, and review SQL/undo before explicit go. Credential rotation must preserve decryptability of retained evidence.
- Restore only after evidence is preserved and the recovery target is approved. Database restore does not restore object bytes, secrets, functions or auth-provider settings. Reconcile object hashes, report versions, BAA evidence, payment history and audit chains.
- Return service in stages after signed acceptance. No publication, feature activation or upload opening follows automatically from incident closure or offline tests.

## Communications and closure

Appoint one authorized spokesperson. Business notices contain factual service impact and remedy without patient details; legal notices require counsel approval. Track containment, recovery and notification UTC times. Perform a post-incident review with causes, controls that failed, corrective owners and evidence of closure; retain records under counsel's schedule/holds.

## Pre-launch exercise

Run synthetic scenarios: stolen coder session, cross-practice request, Paubox/Gmail uncertain send, queue timeout, corrupted signed BAA hash and database restore with a missing storage object. Pass requires measured detection/containment/recovery, correct escalation, no unauthorized disclosure, and a recovery reconciliation—not merely a successful page load. No incident exercise or restore was run today.