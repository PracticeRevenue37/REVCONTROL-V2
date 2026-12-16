import { z } from "zod";
import { looksLikePatientDetails } from "./phi-hint";

export const CALL_TOPICS = ["free audit review", "pricing", "billing services", "other"] as const;
export const CALL_STATUSES = ["New", "Contacted", "Done"] as const;
export const CALL_TEAM_EMAIL = "info@revcontrolai.com";
export const CALL_CONFIRMATION =
  "Thanks — we've received your call request. Our team will confirm your preferred time.";
export const short = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !looksLikePatientDetails(s), "Please remove patient information")
    .refine((s) => !/[\r\n]/.test(s) && !s.includes(String.fromCharCode(0)), "Invalid characters");
/** Phone: digits, spaces, +, ( ) and - only, at least 7 digits. Patient-detail heuristics are not run on phone numbers. */
export const phoneField = z
  .string()
  .trim()
  .min(1)
  .max(30)
  .refine((s) => /^\+?[\d ()-]+$/.test(s) && s.replace(/\D/g, "").length >= 7, "Enter a valid phone number")
  .refine((s) => !/[\r\n]/.test(s) && !s.includes(String.fromCharCode(0)), "Invalid characters");
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const callRequestSchema = z
  .object({
    name: short(100),
    practice: short(200),
    email: z.string().trim().toLowerCase().email().max(254),
    phone: phoneField,
    day: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((s) => {
        const d = new Date(`${s}T00:00:00Z`);
        return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
      }, "Enter a valid day"),
    start: time,
    end: time,
    timezone: short(100).refine((s) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: s });
        return true;
      } catch {
        return false;
      }
    }, "Choose a valid time zone"),
    topic: z.enum(CALL_TOPICS),
  })
  .strict()
  .refine((v) => v.start < v.end, { message: "End time must be after start time", path: ["end"] });
export type CallRequestInput = z.infer<typeof callRequestSchema>;

export function validateCallRequest(input: unknown, now = new Date()): CallRequestInput {
  const v = callRequestSchema.parse(input);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: v.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (name: string) => parts.find((p) => p.type === name)?.value ?? "";
  if (v.day < `${part("year")}-${part("month")}-${part("day")}`)
    throw new Error("Choose today or a future day");
  return v;
}

// Only validated business contact fields enter the booking email.
export function callContactDetails(v: CallRequestInput) {
  return {
    name: v.name,
    practice: v.practice,
    email: v.email,
    phone: v.phone,
    day: v.day,
    start: v.start,
    end: v.end,
    timezone: v.timezone,
    topic: v.topic,
  };
}

export const callSubmissionSchema = z
  .object({
    contact: callRequestSchema,
    submission_key: z.string().uuid(),
  })
  .strict();

export function callAdminLink(base: string, requestId: string, orgId: string | null) {
  z.string().uuid().parse(requestId);
  if (orgId) z.string().uuid().parse(orgId);
  const url = new URL(base);
  if (url.protocol !== "https:") throw new Error("Secure app address required");
  return `${url.origin}${orgId ? `/admin/orgs/${orgId}` : `/admin/support?call=${requestId}`}`;
}
