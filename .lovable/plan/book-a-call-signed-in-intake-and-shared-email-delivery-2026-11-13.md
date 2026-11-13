# Book a call: signed-in intake and shared email delivery

## Changes
- Require the existing server-verified session before accepting booking requests; reject signed-out, expired and invalid sessions before saving.
- Remove Turnstile only from the booking form, submission validation and booking handler. Leave sign-in and other security checks unchanged.
- Use the same configured provider and shared outbox delivery helper as BAA emails; remove the Resend-only booking refusal without changing provider configuration.
- Preserve the unique outbox dedupe key and atomic booking-email lease. Retry uncertain sends as selected; Gmail/Postmark retries can produce duplicate delivered messages even though only one outbox job exists.

## Scope and tests
- Tables to add or alter: none. No SQL, flag changes, publication or live email sends.
- Screens affected: existing Book a call form only; signed-out visitors see a sign-in message.
- Add synthetic tests for absent/invalid sessions, valid submission without CAPTCHA, business-contact validation, provider-independent dispatch, dedupe-key reuse and existing lease refusal.
- Run focused booking/provider/BAA tests and check the preview result. Hosted delivery remains unverified.

## Technical details
- Reuse `authenticatedSecurity`, `callSubmissionSchema`, `CallRequestForm`, `processOutbox` and `deliver`.
- Migration 0164 is already installed; do not reapply it. Summit-only activation remains blocked on the existing fresh-authenticator admin guard and will not be bypassed.
- Today's BAA send/provider could not be confirmed from the available outbox rows; this change reuses its exact code path and current runtime provider selection.