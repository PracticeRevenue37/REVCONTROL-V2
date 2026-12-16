// Admin cancel rule for booked calls. Pure and browser-safe. The database enforces the same rule in admin_call_cancel (0201).
export const CALL_LENGTH_MS = 30 * 60_000;
export const ADMIN_CANCEL_CONFIRM =
  "The practice and the team will be emailed that this call is cancelled, and the time is released for new bookings.";

/** Only a Booked call whose 30-minute slot has not ended can be cancelled by an admin. */
export function adminCancelAllowed(status: string, slotStart: string | null, now = new Date()): boolean {
  if (status !== "Booked" || !slotStart) return false;
  const end = new Date(slotStart).getTime() + CALL_LENGTH_MS;
  return Number.isFinite(end) && end > now.getTime();
}
