CANCELLED – not used. The move uses the clean-start bootstrap in bootstrap/README.md.

# Full copy: Lovable Cloud -> own Supabase project (no data loss)

Supersedes the clean-start path in bootstrap/README.md for this move. Do NOT run bootstrap 10/20/40 on the target; the export carries schema, data and migration history.

## 0. Before you start
- New project on Postgres 17, BAA signed, app host BAA-covered.
- `docs/migration/before_counts.txt` is an early baseline. Ask the agent to re-take it inside the freeze window, right before export.

## 1. Freeze (switch-over day)
- Uploads already OFF (`uploads.accept_real=false`). Announce a short pause; no sign-ups/edits until switch.
- Agent re-takes counts -> `before_counts.txt`.

## 2. Export
More -> Database -> Manage -> Settings -> Export project data -> Database -> Export -> Start export. Download from the email link. (Once per 24h.)

## 3. Restore (Windows PowerShell, from your laptop)
```powershell
$sec = Read-Host "New DB password" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
$TGT = "host=aws-0-<region>.pooler.supabase.com port=5432 dbname=postgres user=postgres.<new-ref> sslmode=require"
pg_restore --list .\export.dump > toc.txt
# 3a app schemas + data (public, app_private, drizzle, extensions objects)
pg_restore -d $TGT --no-owner --no-privileges -n public -n app_private -n drizzle .\export.dump
# 3b auth + storage metadata, data only (schemas already exist on Supabase)
pg_restore -d $TGT --data-only --disable-triggers -t users -t identities -t mfa_factors -n auth .\export.dump
pg_restore -d $TGT --data-only -t buckets -t objects -n storage .\export.dump
Remove-Item Env:PGPASSWORD
```
If 3a reports errors, stop and send the agent the error lines (no data). Restore `auth` before relying on any FK to auth.users.
Then re-apply grants/policies: `psql $TGT -f bootstrap\05_prepare.sql` and `bootstrap\30_platform_objects.sql` (cron jobs, realtime, storage policies, auth triggers).

## 4. Files
Export excludes file bytes. Buckets to copy (same paths): `uploads` 391 objects (~11.8 MB), `reference` 53 (~123 MB, can instead be re-created by the reference loaders). `database_export_*` buckets are old exports; do not copy.
Method: pending decision (see roadmap).

## 5. Settings not in the export
- Same exact values: PHI_KEY, PHI_KEY_ID, PHI_SALT, PHI_KEYS_PREVIOUS (otherwise stored names cannot be decrypted), SIGNUP_IP_SALT.
- All other env vars: see docs/PORTABILITY.md.
- Auth settings: site URL, redirect URLs, SMTP, MFA, password policy (docs/PORTABILITY.md).
- `update app_private.cron_config set token = encode(gen_random_bytes(32),'hex'), base_url='<new host>/api/public/cron/', enabled=false where id=1;`

## 6. Verify
```powershell
psql $TGT -f bootstrap\verify.sql > new_verify.txt   # compare with bootstrap\expected_verify.txt
psql $TGT -At -F "`t" -c "select n.nspname||'.'||c.relname,(xpath('/row/n/text()',query_to_xml(format('select count(*) n from %I.%I',n.nspname,c.relname),false,true,'')))[1]::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in ('public','app_private','drizzle') order by 1" > after_counts.txt
```
Every line must equal before_counts.txt. Also check auth.users/identities/mfa_factors and storage object counts. Run the audit hash-chain check; staging check: existing sign-in + MFA, open report, download file, one synthetic audit.

## 7. Switch
Point domain to new host; set cron_config.enabled=true; keep Cloud unchanged as fallback.

## 8. Watch 48h, then decide on retiring Cloud.
Note: all users must sign in again (old sessions are signed by the old project).
