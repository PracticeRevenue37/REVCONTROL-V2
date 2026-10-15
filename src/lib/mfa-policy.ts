import type { Role } from './auth-roles';

/** PRD 13.2: staff (admin, coder, sales) must always use two-step sign-in; practice users choose. */
export const isStaffRole = (r?: Role | null) => r === 'coder' || r === 'sales' || r === 'admin';

/** Staff can never turn two-step sign-in off. */
export const canTurnOffTwoStep = (r?: Role | null) => !isStaffRole(r);

type Aal = { currentLevel: string | null; nextLevel: string | null } | null | undefined;

/** Whether sign-in must stop at the code / setup screen before opening the app. */
export function needsCodeScreen(role: Role | null | undefined, aal: Aal): boolean {
  if (aal?.currentLevel === 'aal2') return false;
  if (isStaffRole(role)) return true;
  return aal?.nextLevel === 'aal2';
}

/** A setup (QR code) is reused for this long so reloading /mfa keeps the same code. */
export const PENDING_SETUP_MS = 10 * 60_000;
export type PendingSetup = { userId: string; id: string; qr: string; secret: string; createdAt: number };
const KEY = 'mfa_pending_setup';

export function readPendingSetup(userId: string, now = Date.now(), store: Pick<Storage, 'getItem' | 'removeItem'> = sessionStorage): PendingSetup | null {
  try {
    const raw = store.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as PendingSetup;
    if (p.userId !== userId || now - p.createdAt > PENDING_SETUP_MS) { store.removeItem(KEY); return null; }
    return p;
  } catch { return null; }
}
export function savePendingSetup(p: PendingSetup, store: Pick<Storage, 'setItem'> = sessionStorage) {
  try { store.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}
export function clearPendingSetup(store: Pick<Storage, 'removeItem'> = sessionStorage) {
  try { store.removeItem(KEY); } catch { /* storage unavailable */ }
}

/** Supabase returns the QR as raw SVG text; turn it into something an <img> can show. */
export const qrSrc = (qr: string) => (qr.startsWith('data:') ? qr : `data:image/svg+xml;utf8,${encodeURIComponent(qr)}`);
