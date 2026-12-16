# Own meeting booking (replaces Calendly)

## What I confirmed first (read-only)
- The live journal has 199 rows, so the new SQL is **0199** and its run file will refuse to run unless it finds exactly 199.
- `call_requests` is empty (0 rows), admin-only to read, and `call_request_submit` already enforces sign-in, the `call_requests` flag (on, 100%) and 3 requests per email per day. Its status list is New / Contacted / Done.
- `booking-webhook` sets `organizations.call_booked_at` and `lead_status = 'call_booked'` (unless already `tier2_requested` / `tier2_delivered`) and writes a `call_booked` audit entry; the existing organization trigger then feeds Zoho.
- Email today sends fixed wording only and refuses every attachment, and the Microsoft sender has no attachment support yet. Booking emails with a date, a link and an invite therefore need a narrow, deliberate exception (below).

## What you get
1. **Admin > Settings > Booking**: each weekday on/off with one or more time ranges, meeting length (30 min), time zone (America/New_York), blocked dates, minimum notice (4 hours), how far ahead practices can book (60 days), one meeting link. Saving needs the usual fresh authenticator check and is logged.
2. **Practice booking page**: "Book a review call" on the report and dashboard, plus an optional "Book your onboarding call" step after setup with "Skip for now". Month calendar with only available dates selectable, then 30-minute slots. Name, work email, phone and practice are prefilled. "Times are in Eastern Time" and "Please don't include any patient information" stay visible. No free-text box.
3. **No double booking**: the database allows one active booking per slot; the second person sees "That time was just taken" and fresh slots.
4. **"You're booked" page**: date, time, meeting link, details, Reschedule and Cancel. Both need sign-in (no public links). One upcoming call per practice; rescheduling moves it and frees the old slot.
5. **Emails from the info@ mailbox (Microsoft Graph)**: confirmation to the practice and notification to the team, each with the meeting link and a calendar invite; an updated invite on reschedule and a cancellation on cancel, so calendars update themselves.
6. **Admin > Support inbox > Upcoming calls**: practice, contact, date/time, status, with Mark done / No-show. The practice dashboard shows its upcoming call.
7. **Lead status**: booking sets `call_booked` exactly as the webhook does, so the Zoho sync is unchanged. Cancelling does not move the lead back (the webhook has no such step either).

## Build order
1. Run file `docs/0199_MEETING_BOOKING_RUN.sql` (plus mirror source `docs/0199_meeting_booking.sql`), delivered for you to review and run. Nothing applied by me.
2. Shared slot and invite rules with tests, then the booking server endpoint.
3. Practice booking page, confirmation page, dashboard card, onboarding step.
4. Admin Booking settings and Upcoming calls list.
5. Booking emails and invite.
6. Full test suite, type check, build, browser check at desktop and phone width; report counts.

## Technical details
**0199 (one transaction, preflight 199 rows, guarded undo, explicit owner/revoke/grant)**
- `call_requests`: add `slot_start`, `slot_end` (timestamptz), `booking_seq` (int, for invite updates), `cancelled_at`; widen the status check to add `Booked`, `Cancelled`, `No-show`. The old day/window/time zone columns stay and are filled from the slot.
- Partial unique index on `slot_start` where status is `Booked` (the double-booking guard), plus one on `org_id` where status is `Booked` and still upcoming is enforced in the function.
- Settings row `booking.config` in `engine_settings`, seeded Mon–Fri 09:00–17:00 ET, 30 min, 4 h notice, 60 days, empty link; booking stays closed while the link is empty.
- Functions: `admin_save_booking_settings` (admin + step-up, validates ranges/dates/https link, logged); `booking_slots(from, to)` (open slots computed in Eastern Time, daylight-saving safe, minus booked, blocked and too-soon times; returns times only, never who booked); `call_booking_book`, `call_booking_reschedule`, `call_booking_cancel` (service-only, session verified by the server, same flag check and daily limit as `call_request_submit`, re-check the slot under a lock, queue the emails, set lead status and audit entry); `call_booking_mine` (the caller's own practice's upcoming call); `admin_upcoming_calls`, `admin_set_call_outcome` (Done / No-show, logged by the existing status trigger).
- Existing RLS on `call_requests` is untouched: practices never read the table, only their own booking through the function.
- `tests/sql/role_isolation_matrix.sql` extended for every new function.

**App code**
- `src/lib/booking.ts`: settings schema, slot maths mirror for the calendar, `.ics` builder (stable UID, sequence, REQUEST/CANCEL).
- `src/backend/fns/call-requests.server.ts`: add book / reschedule / cancel / slots actions beside the existing submit.
- `CallRequestForm` becomes the calendar picker; `CallRequestsInbox` gains Upcoming calls; new confirmation route; Dashboard and Onboarding get the entry points.
- Email: four new fixed templates (`booking_confirmed`, `booking_updated`, `booking_cancelled`, `booking_team`). The only variable parts are the validated date/time, the meeting link from settings and, for the team, the practice name. The attachment refusal is relaxed for these templates only, for exactly one generated `text/calendar` file; every other email keeps refusing attachments. `graphSendMail` gains that one attachment.
- Booking emails go out only through the Microsoft sender. If it is not configured the booking still stands and the email is marked skipped, as today.

## Tests
- `tests/booking-slots.test.ts`: weekly hours with several ranges, off days, blocked dates, minimum notice boundary, past times, 60-day limit, daylight-saving change days (March and November), booked slot removed.
- `tests/booking-ics.test.ts`: valid invite, same UID with rising sequence on reschedule, CANCEL on cancel, no free text, line folding/escaping.
- `tests/booking-intake.test.ts` (extend): sign-in required, flag off refused, daily limit, slot taken message, retry with the same key is safe, a practice cannot reschedule or cancel another practice's call.
- `tests/booking-email.test.ts`: only booking templates may carry one calendar file; any other template or file type is still refused; team copy has no phone/email of the contact.
- `tests/sql/meeting_booking.sql` (disposable database only): two bookings for one slot, second fails; cancel frees the slot; reschedule is atomic; lead status set to `call_booked` but not when already Tier 2; audit entries written; settings validation; grants; undo restores the previous state; wrong-order run refused.
- Existing `tests/booking-intake.test.ts`, `zoho-lead-privacy`, `webhook-token` and the role matrix stay green.
- Browser check with synthetic accounts at 1280 and 390 px: book, see "You're booked", reschedule, cancel, admin marks done.

## Decisions I made (say if you want different)
- Booking, Reschedule and Cancel all need sign-in; no links that work without it.
- One upcoming call per practice. Reschedule and Cancel allowed until the start time.
- Team notification goes to the same team address used for call requests today.
- The `booking-webhook` endpoint stays in place, unused, so nothing else changes.

## Not checked / risk
- I did not check which email sender is active on the live site or that its mailbox is info@; booking emails need the Microsoft sender switched on there.
- Risk: this is the first email in the app to carry a date, a link and an attachment. It is limited to booking templates and contains no patient data, but it is a real change to the "fixed text, no attachments" rule and should be reviewed as such.
