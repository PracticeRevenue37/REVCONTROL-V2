import { supabase } from "./supabase";
type VerificationRequest = { resolve: () => void; reject: (error: Error) => void };
let listener: ((request: VerificationRequest) => void) | null = null;
export const registerVerification = (next: typeof listener) => {
  listener = next;
};
export function ensureStepUp(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!listener) return reject(new Error("Please verify your identity again."));
    listener({ resolve, reject });
  });
}
export async function securityRequest(action: string, body: Record<string, unknown> = {}) {
  const { data } = await supabase.auth.getSession();
  const response = await fetch("/api/public/auth-security", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
    },
    body: JSON.stringify({ action, ...body }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "Please try again later.");
  return result;
}
