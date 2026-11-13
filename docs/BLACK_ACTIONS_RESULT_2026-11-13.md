# Dashboard black-box actions

Reproduced using intercepted synthetic localhost practice data: primary action links inherited the prose-link ink colour, identical to their fill in both themes. Fixed one selector in src/workspace-theme.css to exclude ui-control and flow-button links; all variant styling and handlers remain unchanged.

Checked 390/1024/1440 in light and dark: labels visible, no overflow, primary action contrast restored, focus outline visible, keyboard Enter opens /app/settings. Six affected-panel screenshots inspected before/after. No hosted requests or database changes. Existing /app leaf metadata inspected and retained.

Build OK. Earlier offline suite: 1,174 passed, one unrelated exact-two-day reminder test failed, 14 skipped; reminder test passed 17/17 on isolated rerun. No test changes made to hide the failure. Loading/disabled states were not directly exercised in this link-only flow; markup and logic unchanged. No publication.

Design-taste-frontend guidance used only to preserve the existing component treatment and inspect the result; no redesign or new assets. Root architecture-note addition skipped because AGENTS.md is at its enforced size budget.