# Recovery limits (proposal — build after approval)

Audit math, findings and published reports stay unchanged. These rules only decide which recovery lines the team works and how the ROI view shows a fee.

## 1. Minimum line amount

- Admin setting "Minimum line to work", default **$25**, changeable per practice (blank = use the default).
- Lines below it stay in the ledger for the record but show **"Below minimum ($25) — not worked"** and are left out of the "to work" list and the monthly count.
- They still count as "identified" in totals, so report totals don't change.

## 2. Monthly cap per practice

- Admin setting "Max lines worked per month" per practice. No limit unless an admin sets one.
- "Worked" = a line moved to In progress (by a person or by an appeal being started) in that calendar month.
- When the cap is reached, the server refuses more: **"Monthly recovery limit reached (N lines) — remaining lines carry over to next month."**
- Suggested order for the "to work" list: nearest appeal deadline first, then largest amount.
- Lines already in progress, won or recovered are never affected.

## 3. Skip lines past the appeal deadline

- Denial lines already carry the payer's appeal deadline. Once it has passed, the line is automatically marked **Not pursued** with the reason **"Past payer appeal deadline (DD Mon YYYY)"**, and it no longer counts toward work or the cap.
- Underpayment and A/R lines have no stored deadline today: they show **"Appeal deadline unknown"** and are not skipped. (Adding per-payer deadlines can come later.)
- A line with a payment already received after the deadline still counts as recovered if an 835 proves it.

## 4. Fee percentage (display only)

- Admin-only per practice setting, stored as a percentage (0–100, two decimals). **No default**: blank means the ROI view shows no fee.
- ROI view adds: Recovered (835-proven) · Fee at X% · Net to practice. Clearly labelled "Estimate for display — not an invoice".
- Never charged, invoiced or emailed; not in any automatic job.
- Changes need a fresh authenticator code and a reason, and are logged.

## 5. Record

Add to PROJECT_RECORD.md: "Recovery fee model (percentage of recovered cash) is display-only and must be reviewed by a lawyer before any use for billing."

## Screens

- Admin → practice page: new "Recovery limits" card (minimum line, monthly cap, fee %, reason box).
- Practice Recovery page: line tags for "Below minimum", "Past deadline", "Deadline unknown"; a "12 of 40 lines worked this month" counter when a cap exists.
- ROI view: fee and net rows only when a fee is set.

## Technical details

- One migration (next number, mirrored source copy): `recovery_limits` table (org_id, min_line_usd, max_lines_month, fee_pct, reason, set_by, set_at), admin-only writes via `admin_set_recovery_limits` (step-up + reason + audit_log); practice reads own row except fee is shown only through the ROI RPC.
- `recovery_set_status` / appeal start refuse In progress when below minimum or cap reached; `recovery_ledger` gets additive `skip_reason text`.
- Deadline sweep runs in the existing daily jobs (no new schedule).
- Tests: $24.99 not worked / $25 worked; cap N allows N, refuses N+1, resets next month; past-deadline line auto-skipped with reason; unknown deadline not skipped; fee shows only when set and never writes any charge; settings require admin + code + reason; role isolation matrix extended.

## Questions

1. Should the $25 minimum compare the line's identified amount (what we think is owed) — yes by default?
2. When the cap is reached, should admins/coders also be blocked, or only practice users?
