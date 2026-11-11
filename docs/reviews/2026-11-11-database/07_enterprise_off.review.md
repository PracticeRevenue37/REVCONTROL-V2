# Enterprise — completed static quarantine proposal, held

Choose gating, not an unproven repair of historical 400s. Proposed SQL revokes entry-point execution (including service-role RPC callers), revokes browser SELECT on five Enterprise-only tables, and makes optional branding return null after existing authorization. Existing RLS, membership authorization helpers and report calculations stay unchanged. No new flag writer is needed to guarantee OFF.

Required application deployment, separately held: return 503 ENTERPRISE_DISABLED before any Enterprise handler/API/ticket/admin reads; suppress overview/menu/data calls; keep branding optional; retain current outbound webhook fail-off. Apply SQL and compatible code together, then test direct RPC, table, authenticated service, external API and ticket paths. Direct service-role table access cannot be stopped by these grants, so code gating is mandatory. Database owners remain privileged.

Undo restores exact reviewed RPC/SELECT grants and branding definition, but application denial stays until separate approval to reopen. Capture fresh ACLs/definitions at apply time and stop on drift. No feature flag inserted or enabled; static denial is deliberate. Files: 07_enterprise_gate.proposed.sql and 07_enterprise_gate.undo.review.sql.
