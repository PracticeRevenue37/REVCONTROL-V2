import { supabase } from "./supabase";
import type { PendingSetup } from "./mfa-policy";

/** Two-step sign-in server calls. Pending QR setups are stored server-side (encrypted, 10 minutes), never in the browser. */
export async function mfaRequest<T = Record<string, unknown>>(
  action: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const r = await fetch("/api/public/mfa", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
    },
    body: JSON.stringify({ action, ...body }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? "Please try again later.");
  return j as T;
}
/** Ask the server to queue a security notice for the signed-in user's own account (server re-checks the change). */
export const notifySecurityChange = (kind: "enabled" | "password_changed") =>
  mfaRequest(kind === "enabled" ? "notify_enabled" : "notify_password_changed").catch(() => null);
export const getPendingSetup = () =>
  mfaRequest<{ setup: PendingSetup | null }>("pending_get")
    .then((r) => r.setup)
    .catch(() => null);
export const savePendingSetup = (setup: PendingSetup) =>
  mfaRequest("pending_save", { setup }).catch(() => null);
export const clearPendingSetup = () => mfaRequest("pending_clear").catch(() => null);
