# Move everything from Lovable Cloud to your own Supabase project

Goal: a full copy (all users with passwords, practices, uploads, reports, audit history and stored files) with no data loss, proven by counts, and a short, controlled switch-over.

## Steps

```text
1 Freeze plan  ->  2 Export  ->  3 Restore  ->  4 Files  ->  5 Settings  ->  6 Verify  ->  7 Switch  ->  8 Watch
```

1. **Inventory and freeze window (read-only, by me)**
   - Count rows in every table and objects per storage bucket on Lovable Cloud; save as the "before" sheet.
   - Pick a switch-over time. During it, uploads stay OFF (already) and sign-ups/edits are paused briefly so nothing is written after the export.

2. **Export (you, in Lovable)**
   - More → Database → Manage → Settings → Export project data → Database → Export. Contains the whole database, including user accounts and password hashes.
   - Limits: once per 24 hours, so take it inside the freeze window.

3. **Restore into the new project (you, from your laptop)**
   - Restore with `pg_restore` over the session pooler (port 5432), password via masked prompt, exact PowerShell commands provided.
   - Restore the auth users first, then the app data. Do not run the clean bootstrap kit; the export replaces it.
   - Keep the migration history table, so future migrations continue from 0192.

4. **Copy stored files**
   - The export does not include files (uploads, BAA PDFs, report files). Copy each private bucket, keeping the same paths, since tables store paths, not full URLs.
   - Compare object count and total size per bucket.

5. **Settings the export leaves out (you, on the new project + host)**
   - Secrets/env vars (list from the previous answer), encryption key and salt values (PHI_KEY, PHI_KEY_ID, PHI_SALT, PHI_KEYS_PREVIOUS). These must be the same exact values, or stored patient names cannot be read.
   - Sign-in settings: site URL, redirect URLs, SMTP, MFA, password policy, Turnstile.
   - Scheduler: new cron token on the new project, base URL = new host, `enabled=false` until switch.

6. **Verify (you run, I compare)**
   - verify.sql schema comparison against expected_verify.txt.
   - "After" row counts per table and object counts per bucket must equal the "before" sheet exactly.
   - Hash-chain check of the audit log passes on the new database.
   - Staging check on the new host: one sign-in with an existing account, MFA, open a report, download a file, one synthetic audit run.

7. **Switch-over**
   - Point the domain at the new host, enable scheduler on the new project, keep Lovable Cloud untouched as a fallback (read-only) for an agreed period.

8. **Watch and close**
   - Check errors, emails and jobs for 48 hours; then decide when to retire the Cloud copy.

## Safeguards

- No changes to audit math, the 13 checks, RLS, report numbers or the Summit golden; no data edits during the copy.
- New-project credentials never come to Lovable.
- Lovable Cloud stays as-is until step 7, so nothing is lost if a step fails.
- Uploads remain OFF until verification passes.

## Technical details

- Export is a Postgres dump; restore with `pg_restore --no-owner --no-privileges` then re-apply grants via bootstrap/05_prepare.sql pattern; Supabase-managed schemas (auth, storage) need data-only restore for `auth.users`/`auth.identities`/`auth.mfa_factors` and `storage.objects` metadata.
- Users keep passwords (bcrypt hashes copied). Existing sessions end; everyone signs in again. TOTP factors copy with the auth tables.
- Storage copy: a laptop script using both projects' keys listing and copying objects bucket by bucket (Cloud side via the app's privileged server, since no Cloud keys are given out) — exact method chosen in step 4.
- Sessions issued by the old project are invalid on the new one (different signing keys).

## Open questions

- Freeze window date/time.
- How long to keep Lovable Cloud as a fallback after the switch.
