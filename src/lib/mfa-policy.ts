import type { Role } from "./auth-roles";

/** PRD 13.2: staff (admin, coder, sales) must always use two-step sign-in; practice users choose. */
export const isStaffRole = (r?: Role | null) => r === "coder" || r === "sales" || r === "admin";

/** Staff can never turn two-step sign-in off. */
export const canTurnOffTwoStep = (r?: Role | null, staffRequired = true) =>
  !staffRequired || !isStaffRole(r);

type Aal = { currentLevel: string | null; nextLevel: string | null } | null | undefined;

/** Whether sign-in must stop at the code / setup screen before opening the app. */
export function needsCodeScreen(
  role: Role | null | undefined,
  aal: Aal,
  staffRequired = true,
): boolean {
  if (aal?.currentLevel === "aal2") return false;
  if (staffRequired && isStaffRole(role)) return true;
  return aal?.nextLevel === "aal2";
}

/** A setup (QR code) is reused for this long so reloading /mfa keeps the same code. */
export const PENDING_SETUP_MS = 10 * 60_000;
export type PendingSetup = { id: string; qr: string; secret: string };
/** Number of one-time recovery codes issued after setup. */
export const RECOVERY_CODE_COUNT = 10;

/** Supabase returns the QR as raw SVG text; turn it into something an <img> can show. */
export const qrSrc = (qr: string) =>
  qr.startsWith("data:") ? qr : `data:image/svg+xml;utf8,${encodeURIComponent(qr)}`;
