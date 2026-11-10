# Book a call requests

## Scope and decisions

Build one shared request form, not a live booking calendar. Keep `call_requests` OFF globally until Fiza tests it. No site publication, audit-engine changes, audit math changes, or changes to existing access policies.

Fiza answered “revlens wali” for the team mailbox. Use the previously supplied REVLENS inbox, `revlensucontrolbilling@gmail.com`, as the proposed recipient—not as the sending provider. This is an interpretation for review, not verified mailbox ownership. Preserve the existing owned-domain sender configuration.

Fiza chose that the team confirms the time. Confirmation: **“Thanks — we've received your call request. Our team will confirm your preferred time.”** Do not promise an unconfirmed slot.

## Form and entry points

- Required: name, practice name, work email, phone, preferred calendar day, start/end time window, IANA time zone.
- Topic: free audit review / pricing / billing services / other. Optional message, maximum 500 characters.
- Show exactly: “Please don't include any patient information.”
- Reuse existing input, modal and Turnstile controls. Pre-fill signed-in name/email/practice using the verified account context; remain editable.
- Open from report “Book a review call” (both positions), Unlock more, Help & support, pricing “Talk to us”, and homepage. Preserve existing behavior when the flag is OFF.
- Admin → Support inbox gets a separate Call requests tab with New / Contacted / Done and safe practice links. Guests have no practice link: show “No linked practice”; never match a practice by a typed name or email alone.

## Intake, privacy and delivery

1. Validate all fields on client and server; bound request size, validate email/phone/time zone, reject past dates and invalid/reversed windows, verify Turnstile, and check same-origin requests. Never trust browser-supplied user/org IDs.
2. Enforce three accepted requests per normalized email per UTC calendar day, including concurrent requests. Use the project's persistent atomic rate-bucket pattern rather than memory. This is an app-maintained limit, not a platform-managed service; approval of this plan accepts that tradeoff.
3. Atomically save the request and append a hash-chain audit event containing only request ID and fixed action/status codes. Public users cannot read requests. Admin reads/status changes require current authenticated admin access and existing two-step safeguards.
4. Reuse branded HTML/plain-text email templates and current email delivery/outbox. Team email carries validated business-contact fields, chosen window/time zone/topic, and an Admin practice link only for a server-verified linked practice. Guest requests link to the admin request instead.
5. **Free-text safety:** a warning or pattern detector cannot guarantee no PHI. Save the short message for restricted admin review, reject obvious patient identifiers, and do not automatically send the message to email or Zoho. Team sees a secure link to read it. This intentionally narrows “all details” to avoid transmitting accidental patient information.
6. Applicant confirmation contains only request acknowledgement/window, no free text or report data. Use idempotent queued delivery and record retry/failure status; saving must not falsely imply either email was delivered.
7. Reuse the linked Touseef's Zoho CRM connector and existing task pattern. Only business contact/topic/window plus secure admin link, never message/report/claim/dollar data. Skip CRM for server-verified TEST practices and non-production; use one request ID to prevent duplicate leads/tasks. No CRM calls during planning or synthetic preview tests.

## Flag and preview testing

- Add `call_requests` to Product switches, OFF with 0% rollout and empty allow-list; server enforcement as well as UI.
- All plans may request a call; no paid-plan gate.
- Fiza can enable it at 0% rollout with only her TEST practice in the existing organisation allow-list. That enables signed-in entry points for that practice only; signed-out public visitors stay disabled. Do not use localStorage or query strings to bypass the flag.
- After approval, document exact preview clicks; use Fiza's own sign-in and existing authenticator confirmation to change the flag. Do not enable it ourselves.
- Preview email testing uses only explicitly allowed test inboxes; delivery must be read back before claiming success. A published worker cannot be used to deliver unpublished feature code: verify through the preview send path and do not promise background execution until tested.

## Database and rollback review

Prepare full forward and undo SQL before applying anything. Proposed additive table `call_requests`: nullable verified org/user IDs, business contact fields, requested day/window/time zone/topic, message, New/Contacted/Done status, delivery/CRM tracking, timestamps and submission idempotency key.

- Explicit grants then RLS; admin-only SELECT/UPDATE; server-only intake; no anonymous table read/write and no broadening of support-ticket RLS. Public intake performs verified Turnstile/flag/rate checks before privileged writes.
- Atomic intake integrates the existing rate bucket and audit log; delivery uses existing outbox where supported. Identify any necessary additive outbox metadata before authoring SQL.
- Extend role-isolation matrix for new table/functions. Rollback disables intake, restores changed function definitions exactly and preserves request rows/outbound history; sent emails/CRM records cannot be undone by database rollback.
- Confirm current export backup still appropriate and obtain separate SQL go after full SQL/rollback review. Do not apply during plan approval alone.

## Files and tests

Reuse `SupportDesk`, `Report`, `UnlockMore`, `Pricing`, `Home`, existing Turnstile/security helpers, email templates/delivery, Zoho helper, Product switch catalogue and existing routing conventions. Add only the shared form, focused intake/server helper, typed validation and admin request list required by this feature.

Tests assert required fields; 500 accepted/501 rejected; third daily request accepted/fourth rejected; normalized emails/concurrency/day boundary; invalid Turnstile and OFF flag rejection; org spoofing; admin-only access; safe links; no message/PHI/dollars in outbound DTOs; idempotent retries; TEST/non-production CRM suppression; delivery failures retained; allowed status transitions.

Run the complete local suites with correct runners; run synthetic UI at 390/1024/1440 and light/dark/system. Disposable RLS/integration checks remain blocked without staging and will not be reported as passed. Verify preview submit → saved admin row → email send evidence → admin status readback using permitted synthetic inputs. Report exact files, applied SQL/undo, pass/fail/skips and blockers.

## Current checks and limitations

- Real uploads remain OFF (read-only verified).
- Zoho connector is linked and accessible; no records created.
- Managed email tooling reports no configured `notify.ucontrolbilling.com` sender. The app has an independent existing delivery service; its current provider/domain and inbox delivery are not verified by this result. Do not scaffold or replace it. Keep actual email acceptance blocked until one approved synthetic send succeeds.
- Nothing implemented, emailed, applied, enabled or published during this planning request.