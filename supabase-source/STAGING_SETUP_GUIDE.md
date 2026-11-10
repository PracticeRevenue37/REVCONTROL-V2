# Staging Setup Guide (solo builder edition)

This guide is for **one person working alone**. It sets up a separate, throw-away
copy of your backend ("staging") so you can test start-audit, audit-action,
run-audit and migrations 0016–0018 **without touching production**.

Ground rules — read these first:

- **Never** run anything in this guide against your production project
  (`rudjofkhwrvtsblbxoba`). Each step says which project to use. If you aren't sure, stop.
- **Never** use real patient data. Use only the made-up names and numbers in this guide.
- **Never** paste a secret into chat, a screenshot, a file in this project, or a commit.
- **Nothing here deploys anything automatically.** You type every command yourself.
- If a step fails, stop and use section 13 before going on.

Words used in this guide:

| Word        | Meaning                                                                              |
| ----------- | ------------------------------------------------------------------------------------ |
| Production  | Your real Supabase project. The live app uses it. Don't touch it here.               |
| Staging     | A new, empty Supabase project, used only for testing.                                |
| Dashboard   | The Supabase website (supabase.com) once you're signed in.                           |
| Terminal    | The command window on your computer (Terminal on Mac, PowerShell or WSL on Windows). |
| Project ref | The short ID in a Supabase project's address, e.g. `abcdxyz…`. It isn't a secret.    |

---

## 0. One-time tools on your computer (terminal)

1. Install **Node.js LTS** from nodejs.org.
2. Install the **Supabase CLI**:
   - Mac: `brew install supabase/tap/supabase`
   - Windows: `scoop bucket add supabase https://github.com/supabase/scoop-bucket.git && scoop install supabase`
   - Or, any system: use `npx supabase <command>` instead of `supabase <command>`.
3. Install **Deno** (runs the function tests): see deno.com → Install.
4. Install **Bun** (runs the screen-scan test): see bun.sh.
5. Install **psql** (database client): Mac `brew install libpq && brew link --force libpq`;
   Windows: install PostgreSQL and tick "Command Line Tools" only.
6. Download this project's code: in Lovable, connect GitHub (top right → GitHub) and clone
   the repo, or use **Code → Download**. Open a terminal **in the project folder**.
7. Check everything works:
   ```bash
   supabase --version && deno --version && bun --version && psql --version
   ```

---

## 1. Create a separate Supabase staging project (dashboard)

1. Go to supabase.com → sign in → **New project**.
2. Name it clearly: `rcm-audit-STAGING`. Choose the same region as production.
3. Set a strong database password. Save it in a password manager (e.g. 1Password,
   Bitwarden). **Don't** put it in any file in this project.
4. Wait until the project says "Healthy".
5. Write down the **project ref** (Project Settings → General → Reference ID).
   This guide calls it `<STAGING_REF>`.
6. Put a reminder on the project so you never mix them up: Project Settings → General →
   rename to include the word **STAGING**.

---

## 2. Connect the Lovable project to staging (safest way)

The app's backend address is written in `vite.config.ts` (two lines:
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`). They point at **production**.

**Don't change them in this main project.** If you did and then pressed Publish,
your live app would switch to the empty staging backend.

Do this instead:

1. In Lovable, open this project's menu → **Remix** (makes a separate copy).
   Name it `rcm-audit-STAGING-app`.
2. **Never press Publish on the staging copy.** Use only its preview.
3. In the staging copy, ask Lovable: _"In vite.config.ts, set VITE_SUPABASE_URL to
   https://<STAGING_REF>.supabase.co and VITE_SUPABASE_ANON_KEY to my staging publishable key."_
   - The publishable/anon key is meant to be public. It's fine to give it to Lovable.
   - Find it at: Staging dashboard → Project Settings → API Keys → **Publishable key**.
   - **Never** give Lovable the `service_role` / secret key.
4. Open the staging copy's preview. The sign-in page should load. A brand-new staging
   project has no users yet. That's expected.

To switch back, keep using the original project. You never need to change it.

---

## 3. Environment variables and secrets (names only)

### Where each one lives

| Name                                   | Where                                         | Secret?                            |
| -------------------------------------- | --------------------------------------------- | ---------------------------------- |
| `VITE_SUPABASE_URL`                    | `vite.config.ts` in the **staging copy** only | No (public)                        |
| `VITE_SUPABASE_ANON_KEY`               | `vite.config.ts` in the **staging copy** only | No (public)                        |
| `SUPABASE_URL`                         | Set automatically inside staging functions    | No                                 |
| `SUPABASE_ANON_KEY`                    | Set automatically inside staging functions    | No                                 |
| `SUPABASE_SERVICE_ROLE_KEY`            | Set automatically inside staging functions    | **YES**                            |
| `ANTHROPIC_API_KEY`                    | Optional. Staging → Edge Functions → Secrets  | **YES**                            |
| `ANTHROPIC_MODEL`                      | Optional, same place                          | No                                 |
| `SAM_API_KEY`                          | Optional, same place                          | **YES**                            |
| `PECOS_DATASET_ID`                     | Optional, same place (has a default)          | No                                 |
| `STAGING_DB_URL`                       | Only in your terminal, for psql               | **YES** (contains the DB password) |
| Test tokens `SA_*_TOKEN`, `AA_*_TOKEN` | Only in your terminal, for tests              | **YES** (short-lived logins)       |

The scheduled jobs (migration 0015) also need two stored secrets. You only need them
if you test `daily-jobs`, which isn't part of this guide.

### How to protect them

1. Keep secret values in your password manager, nowhere else.
2. Type them into the terminal with hidden input (examples below). Never use `echo`.
3. Close the terminal when you're done; the values disappear with it.
4. Never add a `.env` file with secrets to this project, and never commit one.
5. If a secret was ever shown on screen, in chat or in a screenshot, rotate it:
   Staging → Project Settings → API Keys (or Database → Reset password).

Safe way to load the database address into your terminal (input is hidden):

```bash
read -s -p "Paste STAGING database connection string: " STAGING_DB_URL; echo; export STAGING_DB_URL
```

Find the string at: Staging dashboard → **Connect** → "Session pooler" → URI. Replace
`[YOUR-PASSWORD]` inside it with your staging DB password before pasting.

---

## 4. Deploy migrations to staging (terminal)

A brand-new staging project is empty, so you must apply **all** migrations, 0001 to
0018, in order. 0016–0018 rely on the earlier ones.

The CLI expects the `supabase/` folder name. This project keeps backend files in
`supabase-source/` on purpose. Make a temporary working copy **outside** the project
folder:

```bash
# from the project folder
rm -rf ~/rcm-staging && mkdir -p ~/rcm-staging/supabase
cp -R supabase-source/migrations supabase-source/functions ~/rcm-staging/supabase/
cd ~/rcm-staging
supabase init --force   # creates config.toml; answer "N" to optional questions
supabase login          # opens the browser
```

Link the working copy to **staging only**:

```bash
supabase link --project-ref <STAGING_REF>
```

The CLI asks for the DB password. Type the **staging** one.

Check that you're linked to staging. The ref printed must be `<STAGING_REF>`, not
`rudjofkhwrvtsblbxoba`:

```bash
cat supabase/.temp/project-ref; echo
```

The CLI needs migration file names like `20260101000001_name.sql`. Rename the copies
(this only changes the copy, not the project):

```bash
cd supabase/migrations
for f in 0*.sql; do n=${f%%_*}; mv "$f" "202601010000${n:2:2}_${f#*_}"; done
ls
cd ../..
```

Preview what will be applied, then apply:

```bash
supabase db push --dry-run   # lists 18 migrations; nothing happens yet
supabase db push             # type "Y" only if the ref is staging
```

Check (dashboard): Staging → Table Editor shows `organizations`, `audit_runs`,
`engine_jobs`, `findings`, `reports`, `report_publish_locks`.

Before 0016 on a **non-empty** database, run the duplicate-active-run query at the top
of `0016_start_audit_guard.sql`. A new staging project has no runs, so it's safe to skip.

---

## 5. Deploy the functions to staging (terminal)

Still in `~/rcm-staging`, still linked to staging:

```bash
cat supabase/.temp/project-ref; echo     # must print <STAGING_REF>
supabase functions deploy start-audit
supabase functions deploy audit-action
supabase functions deploy run-audit
supabase functions deploy parse-file     # needed to read uploaded billing files
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are set for you.
Optional AI summary (hidden input, staging only):

```bash
read -s -p "ANTHROPIC_API_KEY (staging): " K; echo; supabase secrets set ANTHROPIC_API_KEY="$K"; unset K
```

Without it, audits still run; only the written AI summary is skipped.

Check (dashboard): Staging → Edge Functions lists the 4 functions as "Active".

Quick safety check: run-audit must refuse ordinary callers:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<STAGING_REF>.supabase.co/functions/v1/run-audit -H "Content-Type: application/json" -d '{}'
```

Expected: `401` or `403`. If it prints `200`, stop (section 13).

---

## 6. Run the 14 unit/security tests (terminal, no backend needed)

These use made-up data only and don't connect to any real project. Run them from the
**project folder** (not `~/rcm-staging`):

```bash
bun test tests/no-client-run-audit.test.ts
deno test --allow-env --allow-read --allow-net supabase-source/functions/start-audit supabase-source/functions/audit-action supabase-source/functions/run-audit
```

Expected: the bun test says `2 pass`. Deno reports the non-staging tests as `ok`
(14 in total across the three folders) and lists the staging tests as `ignored`.
`ignored` is normal here. Any `FAILED` means stop.

---

## 7. Run the 6 staging-dependent tests (terminal + staging app)

You first need synthetic users and organizations (section 9). Come back here after
section 9.

### 7a. Get a login token for a test user without showing it

Each test user signs in once. The token is valid for about an hour:

```bash
export SUPABASE_URL=https://<STAGING_REF>.supabase.co
read -p "Staging publishable key: " SUPABASE_ANON_KEY; export SUPABASE_ANON_KEY

get_token () {  # usage: get_token VAR_NAME email
  read -s -p "Password for $2: " P; echo
  export "$1"="$(curl -s "$SUPABASE_URL/auth/v1/token?grant_type=password" \
    -H "apikey: $SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
    -d "{\"email\":\"$2\",\"password\":\"$P\"}" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')"
  unset P; [ -n "${!1}" ] && echo "$1 set" || echo "$1 FAILED"
}
```

### 7b. Load the tokens (emails from section 9)

```bash
get_token SA_OWNER_TOKEN        owner.ready@example.test
get_token SA_OWNER_NOBAA_TOKEN  owner.nobaa@example.test
get_token SA_OWNER_NOFILES_TOKEN owner.nofiles@example.test
get_token SA_MEMBER_TOKEN       member.ready@example.test
get_token SA_OTHER_ORG_TOKEN    owner.other@example.test
read -s -p "Staging service_role key: " SUPABASE_SERVICE_ROLE_KEY; echo; export SUPABASE_SERVICE_ROLE_KEY
```

The service_role key is at Staging → Project Settings → API Keys → Secret key.
Use the **staging** key only.

### 7c. start-audit tests (4 tests)

```bash
SA_IT=1 deno test --allow-env --allow-read --allow-net supabase-source/functions/start-audit
```

The last test **creates one real staging audit** for "Ready Org". That's expected.

### 7d. audit-action tests (2 tests)

These need the run ID created in 7c (Staging → Table Editor → `audit_runs` → copy `id`):

```bash
export AA_RUN_ID=<paste run id>
export AA_OWNER_TOKEN="$SA_OWNER_TOKEN" AA_MEMBER_TOKEN="$SA_MEMBER_TOKEN" AA_OTHER_ORG_TOKEN="$SA_OTHER_ORG_TOKEN"
AA_IT=1 deno test --allow-env --allow-read --allow-net supabase-source/functions/audit-action
```

Expected: all `ok`. When finished: `unset SUPABASE_SERVICE_ROLE_KEY`, or close the terminal.

---

## 8. Run the database safe-error test (terminal)

Uses `STAGING_DB_URL` from section 3. It creates fake rows and **undoes all of them** at
the end:

```bash
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase-source/tests/run_engine_safe_error.sql
```

Expected: `PASS` and `ROLLBACK`. Before running it, confirm the password-manager entry
you pasted from is the one labelled STAGING and contains `<STAGING_REF>`.

Then run the count-only check (from the top of `0017_safe_engine_errors.sql`, the part
under "Staging verification"). Paste it into Staging dashboard → **SQL Editor**.
Expected: `0 | 0`.

---

## 9. Create a synthetic organization and billing files

### 9a. Test users (staging app preview)

In the **staging copy** preview, use the free-audit sign-up page to create these users.
All names are made up. `example.test` addresses can't receive real email.

| Email                      | Practice name                    | Purpose                  |
| -------------------------- | -------------------------------- | ------------------------ |
| owner.ready@example.test   | Ready Org (SYNTHETIC)            | complete setup + files   |
| member.ready@example.test  | (invited to Ready Org as member) | permission test          |
| owner.nobaa@example.test   | NoBAA Org (SYNTHETIC)            | skip the BAA step        |
| owner.nofiles@example.test | NoFiles Org (SYNTHETIC)          | sign BAA, upload nothing |
| owner.other@example.test   | Other Org (SYNTHETIC)            | cross-organization test  |

If sign-up asks for email confirmation, confirm each user in Staging → Authentication →
Users → (user) → "Confirm email". Or turn off "Confirm email" in Staging → Authentication
→ Providers → Email. **Staging only.**

To add the member: sign in as owner.ready → Settings → Team → invite
member.ready@example.test, then accept the invite as that user.

### 9b. Finish setup for "Ready Org"

Signed in as owner.ready, complete the setup wizard with made-up details:
practice "Ready Org (SYNTHETIC)", NPI `1234567893`, one location, one provider
"Dr Test Provider", payers "Test Payer A". Sign the BAA (it's a test agreement).

### 9c. Synthetic billing files

Save these two files on your computer and upload them in the Upload Center.
Every name, ID and amount is fictional.

`synthetic_837p.txt`:

```text
ISA*00*          *00*          *ZZ*SYNTHSUB       *ZZ*SYNTHRCV       *260101*1200*^*00501*000000001*0*T*:~
GS*HC*SYNTHSUB*SYNTHRCV*20260101*1200*1*X*005010X222A1~
ST*837*0001*005010X222A1~
BHT*0019*00*SYN0001*20260101*1200*CH~
NM1*85*2*READY ORG SYNTHETIC*****XX*1234567893~
HL*1**20*1~
HL*2*1*22*0~
SBR*P*18*******CI~
NM1*IL*1*TESTPATIENT*ALPHA****MI*SYN000001~
NM1*PR*2*TEST PAYER A*****PI*TPA01~
CLM*SYNCLM001*150***11:B:1*Y*A*Y*Y~
DTP*472*D8*20260115~
HI*ABK:L700~
SV1*HC:99213*150*UN*1***1~
SE*13*0001~
GE*1*1~
IEA*1*000000001~
```

`synthetic_835.txt`:

```text
ISA*00*          *00*          *ZZ*TESTPAYERA     *ZZ*SYNTHRCV       *260201*1200*^*00501*000000002*0*T*:~
GS*HP*TESTPAYERA*SYNTHRCV*20260201*1200*2*X*005010X221A1~
ST*835*0001~
BPR*I*90*C*ACH*CCP*01*999999999*DA*0000000*1234567890**01*999999999*DA*0000000*20260201~
TRN*1*SYNTRN001*1234567890~
N1*PR*TEST PAYER A~
N1*PE*READY ORG SYNTHETIC*XX*1234567893~
CLP*SYNCLM001*1*150*90**12*SYNPAYCLM001~
NM1*QC*1*TESTPATIENT*ALPHA****MI*SYN000001~
SVC*HC:99213*150*90**1~
DTM*472*20260115~
CAS*CO*45*60~
SE*12*0001~
GE*1*2~
IEA*1*000000002~
```

After upload, both rows in the Upload Center should reach "Parsed". If one shows
"Needs mapping" or "Failed", note the message. These are starter files; a parser
message here is a test result, not a reason to use real data.

For "NoFiles Org": sign the BAA but upload nothing. For "NoBAA Org": stop before the BAA.

---

## 10. Run one complete staging audit (staging app preview)

1. Sign in as owner.ready in the **staging copy** preview.
2. Go to the setup wizard → "Run your audit" → press **Run my audit**.
3. You're taken to the status page. Watch the 12 checks change from Waiting → Running →
   Done / Failed / Skipped.
4. Press **Run my audit** again. It must open the same audit, not create a second one.
5. When finished, open the report. With 1 fake claim, expect very small or empty
   results. **That's correct.** The app never makes up findings or dollar amounts.
6. Sign in as owner.other and try the same audit address. It must show "not found".

Remember: passing on 1 fake claim doesn't make the 12 checks production-ready. A
certified coder still needs to review them on a larger synthetic data set.

---

## 11. Check results safely (dashboard SQL Editor, staging)

Rules: look at **counts, statuses and codes**, never free-text error columns, and
never patient-name columns, even in staging (good habit for production).

```sql
-- runs
select id, org_id, tier, status, created_at, started_at, completed_at
from audit_runs order by created_at desc limit 5;

-- engine jobs for one run (no free text)
select engine, status, attempts, error_code, started_at, finished_at
from engine_jobs where run_id = '<RUN_ID>' order by engine;

-- findings: counts only
select engine, count(*) as findings
from findings where run_id = '<RUN_ID>' group by engine order by engine;

-- reports: versions only
select id, run_id, version, created_at from reports
where run_id = '<RUN_ID>' order by version;

-- publish locks (Tier 2)
select run_id, created_at from report_publish_locks order by created_at desc limit 5;

-- safe-error format check: expect 0
select count(*) from engine_jobs
where status = 'failed' and (error_code is null or error_code !~ '^[A-Z_]+$');
```

If a column name differs, use Table Editor to see the real names. Don't select `*`.

**Function logs** (dashboard): Staging → Edge Functions → (function) → Logs. Each line
should be a short JSON line with IDs and codes like `ALREADY_RUNNING`. Any patient name,
claim amount or long database message counts as a failure (section 13).

---

## 12. Roll back each migration (staging dashboard SQL Editor)

Roll back in **reverse order**: 0018, then 0017, then 0016. Practise on staging.

**0018 (Tier 2 publish lock):**

```sql
drop table if exists public.report_publish_locks;
```

Then redeploy the previous `run-audit` version (it uses the lock table).

**0017 (safe engine errors):** not recommended, because it brings back raw error text.

1. Open `supabase-source/migrations/0008_audit_engines.sql`, copy the whole
   `create or replace function public.run_engine…` block (starts near line 678), and run it.
2. Optionally: `alter table public.engine_jobs drop column error_code;`
3. Redeploy the previous `run-audit`. Remove `audit-action` only together with
   reverting the six screens that call it.

**0016 (start-audit guard):**

```sql
drop index if exists public.audit_runs_one_active_tier1;
drop index if exists public.engine_jobs_run_idx;
drop index if exists public.files_org_status_type_idx;
alter publication supabase_realtime drop table public.audit_runs, public.engine_jobs;
```

Then `supabase functions delete start-audit` (staging) and revert the "Run my audit" button.

After a rollback, the CLI still remembers the migration as applied. On staging, the
simplest clean reset is: delete the staging project and redo sections 1–5.

---

## 13. How to recognize a failed deployment

Stop and don't continue if you see any of these:

| Where                       | Sign of failure                                                      |
| --------------------------- | -------------------------------------------------------------------- |
| `supabase db push`          | Any `ERROR:` line, or it stops before listing all 18                 |
| `supabase functions deploy` | "Error", "bundle failed", or the function missing from the dashboard |
| Section 5 curl              | `200` from run-audit without a service key                           |
| Tests                       | Any `FAILED`, or `ignored` when you set `SA_IT=1` / `AA_IT=1`        |
| DB test                     | No `PASS`, or any `ERROR`                                            |
| Staging app                 | "Service isn't set up" / "Couldn't start it" messages                |
| Status page                 | Stays "Queued" more than 3 minutes with 0 checks started             |
| Logs                        | Patient names, amounts, or raw database text                         |
| Count-only check            | Anything other than `0                                               | 0`  |

What to do: write down the step number and the short error code. Don't paste secrets
or logs with patient data. Fix it on staging, or delete and recreate staging.

---

## 14. Dashboard vs terminal

| Step                       | Dashboard                  | Terminal             | Lovable          |
| -------------------------- | -------------------------- | -------------------- | ---------------- |
| 1 Create staging project   | ✔                          |                      |                  |
| 2 Point the app at staging | (copy publishable key)     |                      | ✔ (Remix copy)   |
| 3 Secrets                  | ✔ (function secrets, keys) | ✔ (hidden `read -s`) |                  |
| 4 Migrations               | (check tables)             | ✔                    |                  |
| 5 Functions                | (check Active, logs)       | ✔                    |                  |
| 6 Unit tests               |                            | ✔                    |                  |
| 7 Staging tests            | (copy run id)              | ✔                    | ✔ (create users) |
| 8 DB test                  | ✔ (count check)            | ✔                    |                  |
| 9 Synthetic data           | ✔ (confirm users)          |                      | ✔                |
| 10 Full audit              |                            |                      | ✔                |
| 11 Inspect results         | ✔                          |                      |                  |
| 12 Rollback                | ✔                          | ✔ (function delete)  |                  |

---

## 15. Secrets required (names only)

Required, set automatically in staging functions: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`.

Optional for run-audit: `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `SAM_API_KEY`,
`PECOS_DATASET_ID`.

Used only in your terminal while testing: `STAGING_DB_URL`, `SA_OWNER_TOKEN`,
`SA_OWNER_NOBAA_TOKEN`, `SA_OWNER_NOFILES_TOKEN`, `SA_MEMBER_TOKEN`,
`SA_OTHER_ORG_TOKEN`, `AA_OWNER_TOKEN`, `AA_MEMBER_TOKEN`, `AA_OTHER_ORG_TOKEN`, `AA_RUN_ID`
(not a secret).

Public, not secret: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

---

## Before production (still blocked)

Production stays blocked until you, as owner, have ticked every item in the
"Staging security test checklist" and "PRODUCTION DEPLOYMENT IS BLOCKED" sections of
`HANDOFF_START_AUDIT.md`. Production also needs a confirmed backup / point-in-time
recovery and a certified coder's review of the 12 checks. Ask for help before
taking that step; it isn't covered here.
