# Roadmap

- [x] Item 1: Report Contents scroll highlight + click-to-scroll (client report, sample report, admin preview) + tests + Playwright check
- [x] Item 4 (preview code & tests): Support tickets (ticket number, category, priority, business-hours SLA & holiday admin settings, assigned owner, 5 statuses, overdue flag, PHI-free reminder email)
- [x] Item 2 (preview code & tests): Six new workflow questions (first option best practice, equal weight in workflow score for new audits only, saved reports unchanged)
- [x] Part A: Applied 0180 (with 2 requested edits), mirrored to supabase-source/migrations, postcheck passed
- [x] Part B #1: Underpayments upload text (exact copy)
- [x] Part B #3: Rename "Ledger" -> "Claims" everywhere in UI
- [x] Part B #2: Denied claim recommended action (Appeal / Corrected claim / Adjustment required + reason)
- [x] Part B #8: Average patients per month & per year on onboarding/profile (not in BAA text)
- [x] Part B #4: Certified RCM Specialist & CPC-certified coder label (admin-only certifications)
- [x] Part B #7: BAA form cleanup (remove payer list; first & last name only; read-only pre-filled entity/NPI/address; agreement text/stored BAAs unchanged)
- [x] Part B #5: Appeal letter (editable by provider, 1-2 pages, page-1 summary box, 5 templates by denial type)
- [x] Part B #6: 12-month Adjustments log (feature flag OFF, filters, 3 flags, mark for reversal + note, save adjustment_amount)
- [ ] Apply Part B SQL block (0181) — waiting for Fiza backup + go
- [ ] Hold earlier Item 3 (999/277CA, patient A/R, Audit criteria) until done