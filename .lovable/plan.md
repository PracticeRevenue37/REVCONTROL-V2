# Match the calculator to the website

## What changes
- Restyle only the homepage’s **Revenue leak calculator** to match RevControl: light neutral surface, near-black text/actions and restrained orange emphasis; neutral dark surface with readable light text in Dark mode.
- Fix the dark-blue panel and low-contrast heading shown in your screenshot.
- Give the slider, amount field and specialty selector consistent website styling, spacing and keyboard focus.
- Keep the estimate prominent, with a tidy breakdown and readable amounts that fit on phones.
- Use existing website colour/font tokens only; no new fonts, imagery or animations. The uploaded screenshot is a reference, not an app image.

## What stays unchanged
- Providers slider, monthly amount, specialty options, validation, benchmark rates, formulas, split percentages, dollar formatting, explanatory wording and free-audit link.
- Every other homepage section, navigation, reports and portal screens.
- No tables, SQL, permissions, secrets, emails or publication. Real uploads were verified OFF and will be rechecked before edits.

## Files and checks
- Expected changes: `src/components/marketing/LeakCalculator.tsx` and calculator-scoped rules in `src/styles.css`; no shared control redesign.
- Record the calculator before/after and inspect it at 390, 768/1024 and 1440px in Light, Dark and System.
- Verify heading/field/result contrast, no clipping or overflow, keyboard slider/field/select use and the existing CTA destination.
- Confirm default estimate stays **$86,400 – $129,600**, and changed inputs still update results identically; run existing offline tests.
- Follow design-taste-frontend’s single-component workflow: match the existing direction rather than draw a new website design.

Application edits wait for your **go**, as required by the standing house rules. Tests and before/after browser checks have not run yet.