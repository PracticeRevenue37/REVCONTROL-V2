# Managed email boundary

- Keep this managed registry separate from legacy email-templates.ts and its provider dispatcher; only the fixed-recipient invitation delivery test is registered here. Why: sender verification must not migrate existing operational mail or Paubox.
- Managed templates must render no account/upload/report data or attachments; the test template has no data props and no browser send endpoint. Why: this channel is not authorized for PHI.
- Leave scaffolded sender-domain/display-From constants intact and use the SDK's suppression/idempotency handling. Why: verified domain selection and retries must remain provider-controlled.