# Managed email boundary

- App and auth templates share EmailFrame; the raw admin renderer mirrors its presentation and fixed notice semantics. Why: one visual shell must not introduce account/report personalization or alter sender/verification boundaries.

- Managed app templates use fixed notice definitions shared with the admin renderer; only the validated invitation capability may be dynamic. Why: free-form workflow/contact fields must never reach email bodies or subjects.
- Managed delivery rejects attachments and raw content mismatches, with all sends tied to registered templates and stable event keys. Why: privacy must hold across every caller, not only the UI.
- Leave scaffolded sender-domain/display-From constants intact and use the SDK's suppression/idempotency handling. Why: verified domain selection and retries must remain provider-controlled.