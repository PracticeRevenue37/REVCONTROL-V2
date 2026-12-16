import { z } from "zod";
import { short } from "../call-requests";
import { SLOT_MINUTES, isYmd } from "./hours";

export const BOOKING_TOPICS = ["review call", "onboarding call"] as const;
export const BOOKING_STATUSES = ["Booked", "Done", "NoShow", "Cancelled"] as const;

const slot = z
  .string()
  .datetime()
  .refine((s) => {
    const d = new Date(s);
    return d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0 && d.getUTCMinutes() % SLOT_MINUTES === 0;
  }, "Choose a listed time");
const ymd = z.string().refine(isYmd, "Enter a valid day");

/** Business contact only: free text and patient details are refused. Typed email is contact, not the sign-in address. */
export const bookingContactSchema = z
  .object({
    name: short(100),
    practice: short(200),
    email: z.string().trim().toLowerCase().email().max(254),
    phone: short(30).refine((s) => /^\+?[\d ()-]+$/.test(s) && s.replace(/\D/g, "").length >= 7, "Enter a valid phone number"),
    topic: z.enum(BOOKING_TOPICS),
    slot,
  })
  .strict();
export type BookingContact = z.infer<typeof bookingContactSchema>;

export const bookingRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("availability"), from: ymd, to: ymd }).strict(),
  z.object({ action: z.literal("mine") }).strict(),
  z.object({ action: z.literal("book"), contact: bookingContactSchema, submission_key: z.string().uuid() }).strict(),
  z.object({ action: z.literal("reschedule"), id: z.string().uuid(), slot, submission_key: z.string().uuid() }).strict(),
  z.object({ action: z.literal("cancel"), id: z.string().uuid() }).strict(),
]);
export type BookingRequest = z.infer<typeof bookingRequestSchema>;

export type BookedCall = {
  id: string;
  slot_start: string;
  status: string;
  topic: string;
  meeting_link: string | null;
  practice_name: string;
  name: string;
};

export const BOOKING_ERRORS = {
  taken: "That time was just taken. Please pick another.",
  full: "You've reached today's booking limit. Please try tomorrow.",
  off: "Booking is not open yet. Please contact our team.",
  generic: "We couldn't complete that. Please try again.",
} as const;
