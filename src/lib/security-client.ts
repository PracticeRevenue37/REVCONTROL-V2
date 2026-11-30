import { supabase } from "./supabase";
export type VerificationOptions = { authenticatorOnly?: boolean };
export type VerificationRequest = VerificationOptions & {
  resolve: () => void;
  reject: (error: Error) => void;
};
let listener: ((request: VerificationRequest) => void) | null = null;
export const registerVerification = (next: typeof listener) => {
  listener = next;
};
export function ensureStepUp(options: VerificationOptions = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!listener) return reject(new Error("Please verify your identity again."));
    listener({ ...options, resolve, reject });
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
  if (!response.ok) {
    const headerSec = Number(response.headers.get("Retry-After"));
    const retryAfterSeconds =
      typeof result.retry_after_seconds === "number" && result.retry_after_seconds > 0
        ? result.retry_after_seconds
        : Number.isFinite(headerSec) && headerSec > 0
          ? headerSec
          : undefined;
    throw Object.assign(new Error(result.error ?? "Please try again later."), {
      code: `HTTP_${response.status}`,
      stage: "response",
      status: response.status,
      ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
    });
  }
  return result;
}
