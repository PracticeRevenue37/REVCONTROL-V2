# Fix the black-box dashboard actions

## Scope
- Reproduce the reported /app action appearance using synthetic local data, including the two-step sign-in panel in the screenshot.
- Correct only the confirmed shared button text/fill or sizing issue; retain the existing near-black/orange palette and button effects.
- Keep all actions, navigation, sign-in requirements, data and other pages unchanged. No SQL and no publication.

## Verification
- Check readable labels and keyboard focus in light/dark themes at 390, 1024 and 1440 pixels, including loading/disabled states.
- Capture the affected panel before and after; report anything not reproduced.

## Technical details
- Reuse the existing shared Button/LinkButton and Flow styling; avoid page-specific workarounds if the defect is shared.
- The supplied image is cropped at the top of the action, so it does not establish the precise cause; reproduce before editing.
- The unrelated reminder boundary test failed once in the full suite and passed alone; no email-code fix is included.