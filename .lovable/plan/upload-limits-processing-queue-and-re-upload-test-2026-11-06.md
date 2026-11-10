# Upload limits, processing queue and re-upload test

## What changes for practices

- **Per upload:** up to 100 files and 500 MB in total. Each file is still limited to 50 MB. Each file inside a ZIP counts as one file.
- **ZIP:** up to 100 files (was 50). All other ZIP safety rules stay the same: 500 MB once unpacked, unpack-ratio check, no ZIPs inside ZIPs, and a damaged ZIP adds nothing.
- **Per day:** up to 300 files per practice in a rolling 24 hours. Past that, the upload is refused before anything is stored, with the message "Daily upload limit reached — try again tomorrow or contact support".
- **Queue and progress:** files are read one at a time per practice instead of all at once. The Upload Center shows "12 of 100 processed" for each upload.
- **Admins:** can raise or reset one practice's limits (files per upload, MB per upload, files per day). This needs a fresh authenticator code and a short reason, and every change is written to the activity log.

## Where it is enforced (not just on screen)

1. **Starting an upload:** the server checks the file count, total size and daily total, then opens an "upload batch" for the practice.
2. **Registering each file:** the server refuses any file that is not part of an open batch, or that would go over a limit.
3. **File storage:** the storage rule refuses files with no open batch, so direct storage uploads can't get around the limits. It sits alongside the existing soft-launch switch.
4. **Unpacking a ZIP:** the files inside count toward the daily total. If they would go over it, the whole ZIP is refused and nothing is added.

## Queue

- The browser no longer starts processing each file itself. Files wait in a queue, and the existing background worker takes the oldest waiting file, one practice at a time, one file at a time.
- The current 10-minute stuck-file rule and its admin alert stay as they are.
- "Process again" and column mapping add the file back to the same queue.
- Progress comes from the batch: how many files are processed, have problems, or are still waiting.

## Re-upload test (after the build)

- It runs in a **new "Upload Lab TEST" practice** (marked Test, synthetic data only), not Summit. Summit stays reserved for the golden audit.
- Cases, each showing claims, payment lines and audit duplicate counts before and after:
  1. The same file uploaded again: expect the duplicate notice and nothing added.
  2. Same file name with different content: treated as a new file, with no duplicate claims.
  3. A file for a new month: only the new month's rows are added.
  4. An 835 and a CSV that cover the same payments: the 835 wins, with no double payments.
  5. 101 files, 501 MB, and the 301st file of the day: each refused with the right message.
- Then I run a Tier 1 audit on the Lab practice and confirm no duplicate findings or dollar amounts. Audit math is not touched.
- Results are shown as a table. Creating the Lab practice and its synthetic rows is the only data change.

## Decisions needed

- Is a new "Upload Lab TEST" practice OK? It needs an owner sign-in: your account or a new synthetic one?
- Should automatic pulls from connected billing systems count toward the 300-a-day limit? (Proposed: yes.)

## Technical details

- New table `upload_batches` (org, created_by, planned file count and bytes, processed/failed counts, status), with RLS (own practice reads its own; admins read all) and grants. It goes in `role_isolation_matrix.sql`.
- New column `files.batch_id`. Per-practice override columns on `organizations` (null means the default), changed only through `admin_set_upload_limits` (admin plus fresh step-up proof, audit log entry).
- New `start_upload_batch(p_files, p_bytes)`; `register_file` gains batch checks; storage policy on `uploads` adds `upload_batch_open(org)`; `parse-file` ZIP unpack checks the daily quota inside the same transaction.
- Queue: files get `status='queued'`. `claim_next_upload_file()` uses `FOR UPDATE SKIP LOCKED` with a per-practice advisory lock and is driven by the existing minute worker/wake. No new queue engine.
- `ZIP_LIMITS.files` goes 50 to 100. The email grouping uses `batch_id`, so the "N of M" count becomes exact.
- Tests: limit boundary tests (100/101 files, 500/501 MB, 300/301 a day, admin override); queue-order tests; a SQL CI test for the storage and register refusals. Then the full suite.
- One migration, mirrored in `supabase-source/migrations` with the next number.
