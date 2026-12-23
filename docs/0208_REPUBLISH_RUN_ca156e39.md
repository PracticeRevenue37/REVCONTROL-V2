> **VOID - do not use.** Production runs `src/`, not Supabase edge functions. Republish from the admin Republish dialog (quiet since 365975af).

# Republish report for run ca156e39 after 0208

Written for: the person who applies 0208 and republishes the Willow Creek TEST report.
Scope: run `ca156e39-0521-4008-a27a-b92f8334924d` only (organization is a test org). Nothing else is touched.
Nothing here has been run. Do not push until the PM approves and Lovable is idle.

## What the reader sees, and where it comes from

- The web report (`report_for_viewer`) and the print/PDF copy read the **stored payload** of the newest published
  version of the report (`reports.payload`). They do not read live tables.
- The server PDF route is off (`server_report_pdf` absent or OFF; `report_pdf_bundle` not installed). Downloads use the
  same stored payload through the browser print flow.
- So the 0208 recompute changes `findings` and `provider_scores` at once, but **the readers keep the old numbers until a
  new version is published**. Republishing is what changes the readers.
- The stored payload is built by `build_report_payload` (live tables at publish time) plus `tier2_payload`
  (new bucket fields from 0208), then narrated by the AI. The denial figures come from the narrative input (`summaryFor`).

## Why not the normal publish

The edge function action `publish` ends with `crm-sync` and `send-email`. Both process queues for every
organization, so a normal publish would push other organizations' queued rows. The republish step below uses the new
action `republish`, which builds and saves one new version and skips both calls. It is synchronous and never marks the
run as failed.

## Deploy the edge function (once, by the project owner)

Who: the owner of the Supabase account that has project `nqybanhbkwngworihnfb`.
Login: `supabase login` (browser sign-in to your own Supabase account). The CLI keeps its token in the operating
system's credential store. Nothing is written to the repository.

Working folder outside the repo, for the function only (no migrations are deployed this way):
```bash
mkdir -p ~/rcm-deploy/supabase/functions && cd ~/rcm-deploy
cp -R <repo>/supabase-source/functions/run-audit <repo>/supabase-source/functions/_shared supabase/functions/
supabase init --force                         # creates config.toml; decline the optional questions
supabase link --project-ref nqybanhbkwngworihnfb
cat supabase/.temp/project-ref; echo          # must print nqybanhbkwngworihnfb
supabase functions deploy run-audit --project-ref nqybanhbkwngworihnfb
```
`run-audit` imports `../_shared/safe-error.ts`, so `_shared` must be copied too. JWT checking stays on (the default), so
the gateway requires a valid token; the service_role key is one.

Secrets: names only, never values.
```bash
supabase secrets list --project-ref nqybanhbkwngworihnfb
```
Look for `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL`. `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_URL` are provided by
Supabase to the function and do not need setting. If a secret must be set, use the hidden prompt from
`supabase-source/STAGING_SETUP_GUIDE.md` (`read -s`), never a value on the command line.

## Which narrative model

The function uses `ANTHROPIC_MODEL` if it is set. Otherwise it uses the model of the active narrative prompt in the
database, and only if neither exists, `claude-haiku-4-5`. The stored narrative records the model it used. To see the
prompt model (read-only, in the SQL editor):
```sql
select version, model from prompt_versions where task = 'narrative' and is_active;
```
Send back the names from `supabase secrets list` and the model string from that query. Do not send any key.


## Preconditions (all must hold)

1. 0208 applied. Read-only:
   ```sql
   select count(*) as journal_rows, (select hash from drizzle.__drizzle_migrations order by created_at desc limit 1) as latest_hash
   from drizzle.__drizzle_migrations;
   ```
   Expect 209 rows and the latest hash equal to the sha256 in `docs/0208_TIER2_BUCKETS_RUN.sql`.
2. `docs/0208_TIER2_BUCKETS_CHECK.sql` statements 3 and 4 reviewed (bucket counts and scorecard rows for the run).
3. The edge function in your Supabase project is the version from `supabase-source/functions/run-audit` that has
   the `republish` action. Deploy it yourself (backend source lives in `supabase-source/`, not Lovable). Harmless check
   from your terminal, with the key read from an environment variable and never pasted into chat:
   `{"run_id":"00000000-0000-0000-0000-000000000000","action":"republish","change_note":"check"}` should return NOT_FOUND
   (not VALIDATION_FAILED and not a 400).
4. The deployed function's `ANTHROPIC_MODEL` is the model you want (the v1 report used claude-sonnet-5-5). The function
   default is claude-haiku-4-5; a different model changes the narrative.
5. The run status is `complete` (tier 2, test org). The 0208 recompute guard expects `complete`; coder-typed dollars are 0 of 29 coder-edited findings, so the recompute keeps no typed amounts.
6. The PM has approved the change.

## Steps

1. Read the current published version (read-only):
   ```sql
   select id, version, published_at, unpublished_at, superseded_at, change_note,
          payload->'narrative'->>'source' as narrative_source
     from reports where run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' order by version desc;
   ```
   Expect the newest row to be report `a5061534…` (full id from this query) with `unpublished_at` null. Write its id and
   version N down.

2. Write the request body to a file in your scratchpad (replace the actor id with yours):
   ```json
   {"run_id":"ca156e39-0521-4008-a27a-b92f8334924d","action":"republish",
    "change_note":"Tier 2 buckets (0208): numbers, criteria and narrative regenerated","actor_id":"<your auth user id>"}
   ```

3. Send it from your own terminal (not from the app, Lovable or chat). Keep the key out of command lines and history:
   ```bash
   umask 077                                   # files created below are readable only by you
   CFG="$HOME/.rcm-republish.curl"             # outside the repo
   read -r -s -p "service_role key (hidden): " KEY; echo
   printf 'header = "Authorization: Bearer %s"\nheader = "Content-Type: application/json"\n' "$KEY" > "$CFG"
   unset KEY
   curl -sS -X POST "https://nqybanhbkwngworihnfb.supabase.co/functions/v1/run-audit" \
     -K "$CFG" --data-binary @"$HOME/rcm-republish.json"
   rm -f "$CFG"
   ```
   `$HOME/rcm-republish.json` is the step 2 body. It contains no key. The key is copied from the Supabase dashboard
   (Project Settings, API, service_role) and is used only in this command, in the header file, which is deleted at once.
   Expected response: `{"report_id":"<new id>","version":N+1,"held":false,"narrative_source":"claude"}`.
   - `held: true`: the new version is not published and version N stays live. Stop and read `hold_reason`.
   - `narrative_source` other than `claude`: the narrative fell back to the template. The version is already live. Go to
     step 5 at once and report it.

4. Verify (read-only):
   ```sql
   select id, version, published_at, unpublished_at, superseded_at, change_note
     from reports where run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' order by version desc limit 3;

   select payload->'tier2'->'documentation_gap'->>'at_risk_sample_usd' as gap_at_risk,
          payload->'tier2'->'not_priced'->>'lines' as not_priced_lines,
          jsonb_array_length(payload->'scorecards') as scorecards,
          payload->'scorecards'->0->>'documentation_gap_pct' as first_gap_pct
     from reports where id = '<new report id>';

   select (payload->'narrative')::text ilike '%cannot comment%' as still_says_no_denial_data,
          (payload->'narrative')::text like '%120%' as mentions_120
     from reports where id = '<new report id>';
   ```
   Expect: N+1 published with `unpublished_at` null; N has `unpublished_at` set (and `superseded_at` when the history flag
   is on); the bucket fields are present; `still_says_no_denial_data` false; `mentions_120` true. Compare the bucket
   totals with `docs/0208_TIER2_BUCKETS_CHECK.sql` statement 3.
   Then open the report page as the test org owner: the newest version is shown and the scorecards show the buckets.

5. Rollback, only if step 3 or 4 is wrong (guarded; replace the ids):
   ```sql
   update reports set unpublished_at = null, superseded_at = null
    where id = '<report N id>' and run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' and version = N and unpublished_at is not null;
   update reports set unpublished_at = now()
    where id = '<new report id>' and run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' and version = N+1 and unpublished_at is null;
   ```
   Check the first statement returns 1 row and the second returns 1 row. Do not run the normal `publish` action to fix it.

## What this changes (and what it does not)

- Writes: one new `reports` row for this run, `unpublished_at` on version N, the run's `audit_runs` status (set to
  `complete`), the organization's `lead_status` if it is behind, and one `audit_log` row (`republish_report`).
- Does not call `crm-sync`, does not send email, does not create monitoring tasks, and does not touch any other run or
  organization.
- Calls the AI once for the narrative (the same as the normal publish).
