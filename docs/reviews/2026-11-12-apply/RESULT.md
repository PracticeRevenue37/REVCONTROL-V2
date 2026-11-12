# Apply result — 12 Nov 2026 (backup rcm-audit_261112.backup, 11:30:19 UTC, private bucket database_export_12_11_26)
uploads.accept_real = false throughout. Not published. Review queue / report 8af1b3f4 untouched. No audits rerun, no LEIE reload.

| # | Item | Applied migration | Mirror | Undo |
|---|------|-------------------|--------|------|
| 1 | BAA 2026-11-10 | drizzle 0151_baa_20261110_acceptance | supabase-source 0152 | 1_baa.undo.sql (contains exact captured sign_baa) |
| 2 | LEIE count guard | drizzle 0152_leie_activate_count_guard | supabase-source 0153 | 2_leie.undo.sql |
| 3 | retention_due → retention.prospect_days | drizzle 0153 | supabase-source 0154 | 3_retention.undo.sql |
| 4 | Appeals past-deadline estimate | drizzle 0154 | supabase-source 0155 | 4_appeals.undo.sql |
| 5 | chart_review_ai off switch | code only | — | revert code |

Checks: all passed (see chat report). Full suite 928 passed, 14 skipped; type check and build OK.
