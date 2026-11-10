# Fix retention identity verification

- Change only Data retention saving in Admin settings and the existing verification request support; no tables, migrations, settings values, switches or publication.
- Remove the page's duplicate step-up: `rpc('admin_set_setting')` already requests verification, unlike the feature-flag RPC. Close the confirmation dialog before opening verification to avoid overlapping dialogs.
- Request an authenticator-only challenge for retention, without changing other callers' password/MFA choices. Keep all existing server session, admin, five-minute proof and audit-log checks.
- Preserve safe error codes instead of replacing every failure with an identity message. Observed telemetry has no retention failure; the database guard's defined refusal is `42501`, `Please verify your identity again.` Do not claim this was a captured response.
- Add synthetic tests for exactly one challenge before saving 90, failed verification preventing save, and server refusal. Check the dialog through a synthetic local browser session; no actual settings writes or security bypass.
- Report tested results and the limitation that a genuine save requires Fiza's own fresh authenticator code.