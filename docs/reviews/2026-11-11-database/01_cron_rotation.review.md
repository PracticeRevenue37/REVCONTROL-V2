# Cron credentials — blocked SQL, not ready to apply

The safe schedule listing identifies `monitoring-monthly` (id 6) as a **managed modern HTTP schedule**, route `/api/public/jobs/monitoring-monthly`, schedule `0 6 3 * *`, body `{"kind":"monthly"}`. The route uses generated `authenticateCronRequest`, with current/previous managed-secret support. `call_app_job(text)` instead reads `app_private.cron_config` row 1 and targets `/api/public/cron/$job`, verified by `cron_token_ok(text)`. These are two different authentication paths.

Do not read or copy `cron.job.command` or export tokens. Do not hand-author managed HTTP schedule SQL; it would bypass managed metadata and may invalidate authentication. Rebinding cron auth is documented as repair, **not proven rotation**.

Before a SQL-go package can cover the user's requested migration to `cron_config`:
1. Establish a supported schedule conversion mechanism preserving the named job/timing/body, or obtain approval to keep managed auth and perform a supported managed rotation.
2. Prepare a compatible handler accepting the new private-config credential before replacing scheduler authentication. An app-private token alone will currently fail the generated monthly handler.
3. Coordinate both credential rotations with all consumers; old tokens must fail only after the deployment and scheduler agree. Generate/write secrets server-side, never as SQL literals or returned values.
4. Preserve safe job metadata/handler definitions for undo; **never restore leaked old tokens**. Recover through newly rotated credentials.

No executable cron SQL is represented as ready, and no token was inspected, rotated or copied. Existing monthly schedule remains active and unchanged. Its exact delivery second is not guaranteed by the managed scheduler.
