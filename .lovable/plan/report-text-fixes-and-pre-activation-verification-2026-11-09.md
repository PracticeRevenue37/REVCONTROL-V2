# Report text fixes and pre-activation verification

## Hard boundaries

- Keep all existing colors, fonts, spacing, layouts, theme files, global CSS and shared UI components unchanged. Text-only/additive corrections; no visual refresh.
- No engine SQL, 13 checks, math, existing RLS or Summit golden input changes. Preserve 130 underpaid lines / $861.02.
- No database migrations, switch activation, audit reruns, rate approval or publishing in this phase.

## 1. CI first — currently blocked

The sandbox has no Docker/Podman, so the disposable database cannot start. Golden engine and SQL isolation matrix are **NOT RUN**, not passed or skipped successfully. Use the existing GitHub pull-request CI job on its disposable stack; obtain its Actions run link/logs and isolation-matrix artifact. Stop on either failure. Never use the live database as a substitute. Further code work waits for CI green, following Fiza's requested sequence.

## 2. Confirm and close the duplicate-definition question

The authoritative fixture expects **6 cross-claim duplicate lines** (CLM501424–CLM501429). **8** refers to the separate same-claim two-primary-biopsy check. Close only the 8-vs-6 interpretation item in `docs/PROJECT_RECORD.md`; fresh execution remains dependent on CI evidence. Do not modify expected values.

## 3. Text-only report corrections

- `src/components/report/Scorecard.tsx`: separate the Today / 90-day / six-month target text clearly, preserving existing marker positions, classes and styles. Check the reported 49 / 74 / 85+ case; if true label overlap cannot be fixed by text alone, stop and report rather than change layout.
- `src/lib/report-to-rcm.ts`: apply equivalent clear target wording to the shared printable report payload.
- `src/components/report/TeamGaps.tsx` and printable team text: append exactly: “Owner totals include unrecoverable items; opportunity total excludes them.” Do not change totals or aggregation.
- Pending prior corrections: add the exact global-rate warning to the existing Win rates copy and document that per-org application requires a locked engine change; label Quick Wins amounts “Estimated.” Restore the prior appeal-status three-column class only if separately approved as restoration of the frozen layout.

## 4. Synthetic-data hygiene — separate from locked Summit

Locate the source of lowercase “liza” and Orthopedics before proposing changes. Do not rename existing accounts or alter Summit fixtures. Plan professional, explicitly synthetic identities for separate non-golden demo fixtures only; do not replace provider NPIs with real identities or change names used by golden assertions.

## 5. Anthropic key and deadline

The replacement `ANTHROPIC_API_KEY` was saved through the encrypted form. It has not been connection-tested, and saving it does not prove the running app uses it. Verify the existing synthetic preflight on the authorized test environment before claiming AI recovery; keep patient-data protections, backoff and alert behavior unchanged. No additional model change without validation; deadline remains 30 November 2026.

## Tests and confirmation

- Paste actual golden engine and SQL isolation results; include failures/skips accurately.
- Run existing report/Quick Wins tests and full unit suite after approved corrections.
- Inspect web and actual PDF at the reported 49 / 74 / 85+ case; check 390/1024/1440 widths in existing themes with synthetic fixtures.
- Confirm protected design files and existing color/font/spacing values have zero diffs, except an explicitly approved restoration.
- Report remaining manual signed-in/remit checks separately. Only after CI green and a separate explicit go may Summit-only flags/reruns be considered; never approve the global rate automatically.

## Tables and credentials

No tables or policies added/changed; no SQL to apply. Anthropic replacement saved; CI run evidence still needed. Manual signed-in checks remain Fiza's responsibility.
