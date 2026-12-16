import { invoke } from "@/lib/api";
import { easternYmd, type BookingSettings } from "./hours";
import type { BookedCall, BookingContact } from "./schema";

/** Group UTC slot instants by their Eastern calendar date for the month calendar. */
export function groupByEasternDay(slots: readonly string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const s of slots) (out[easternYmd(new Date(s))] ??= []).push(s);
  return out;
}
export const loadAvailability = (from: string, to: string) =>
  invoke<{ ok: boolean; slots: string[] }>("call-requests", { action: "availability", from, to });
export const loadMyCall = () => invoke<{ ok: boolean; call: BookedCall | null }>("call-requests", { action: "mine" });
export const bookCall = (contact: BookingContact, submission_key: string) =>
  invoke<{ ok: boolean; id: string }>("call-requests", { action: "book", contact, submission_key });
export const rescheduleCall = (id: string, slot: string, submission_key: string) =>
  invoke<{ ok: boolean; id: string }>("call-requests", { action: "reschedule", id, slot, submission_key });
export const cancelCall = (id: string) => invoke<{ ok: boolean; id: string }>("call-requests", { action: "cancel", id });
export type { BookingSettings };
