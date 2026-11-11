# Cron — unsupported managed rotation/conversion; not SQL-ready

Live job6 monitoring-monthly is a managed modern HTTP schedule. Its handler uses generated current/previous managed secrets. Platform rules prohibit hand-authoring its schedule/auth SQL. Structured delete/update tools exist, but no supported managed-secret rotation/invalidation operation is exposed; rebind_secrets explicitly never rotates.

Private cron token can be rotated by a separately approved server-side data operation (generate with gen_random_bytes, update app_private.cron_config id1, return no values). That is only one credential, not both. Do not represent it as fulfilling the request. Do not store an exposed credential for undo or restore it.

Supported proposed direction: a platform-supported conversion to a SQL-only call_app_job schedule and matching private-token handler, then coordinated rotation and real old-token401 checks. Conversion and second credential retirement remain unavailable through supplied tools. No executable managed schedule SQL or pretend undo is provided. Recovery must rotate forward through fresh credentials and restore safe schedule metadata, never leaked tokens. No publication or mutation authorized.
