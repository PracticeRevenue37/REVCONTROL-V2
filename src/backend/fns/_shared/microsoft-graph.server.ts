// Microsoft 365 mail through Graph with client credentials. Server-only.
// Returns fixed codes only; never logs or returns the secret, token, address or message.
export type GraphResult = { ok: true } | { ok: false; code: string };

const env = (k: string) => process.env[k]?.trim() ?? "";
const ADDRESS = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

export function microsoftConfigured(): boolean {
  return (
    /^[A-Za-z0-9.-]{1,253}$/.test(env("MS_TENANT_ID")) &&
    /^[0-9a-f-]{36}$/i.test(env("MS_CLIENT_ID")) &&
    !!env("MS_CLIENT_SECRET") &&
    ADDRESS.test(env("MS_SENDER_ADDRESS"))
  );
}

let cached: { key: string; token: string; expiresAt: number } | null = null;
let pending: { key: string; promise: Promise<string | null> } | null = null;

/** Test hook: forget the cached token. */
export function resetGraphToken() {
  cached = null;
  pending = null;
}

async function requestToken(signal: AbortSignal, key: string): Promise<string | null> {
  const res = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(env("MS_TENANT_ID"))}/oauth2/v2.0/token`,
    {
      method: "POST",
      redirect: "manual",
      signal,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: env("MS_CLIENT_ID"),
        client_secret: env("MS_CLIENT_SECRET"),
        scope: "https://graph.microsoft.com/.default",
      }).toString(),
    },
  );
  if (!res.ok) {
    await res.text().catch(() => "");
    return null;
  }
  const body = (await res.json().catch(() => null)) as {
    access_token?: unknown;
    expires_in?: unknown;
  } | null;
  if (typeof body?.access_token !== "string" || !body.access_token) return null;
  const seconds = typeof body.expires_in === "number" && body.expires_in > 0 ? body.expires_in : 300;
  // Stop reusing the token a minute before Microsoft expires it.
  cached = { key, token: body.access_token, expiresAt: Date.now() + (seconds - 60) * 1000 };
  return body.access_token;
}

export async function graphToken(signal: AbortSignal): Promise<string | null> {
  const key = `${env("MS_TENANT_ID")}|${env("MS_CLIENT_ID")}`;
  if (cached && cached.key === key && cached.expiresAt > Date.now()) return cached.token;
  if (pending?.key === key) return pending.promise;
  const promise = requestToken(signal, key).finally(() => {
    if (pending?.promise === promise) pending = null;
  });
  pending = { key, promise };
  return promise;
}

export async function graphSendMail(
  m: { to: string; subject: string; html: string; replyTo: string },
  timeoutMs = 25000,
): Promise<GraphResult> {
  if (!microsoftConfigured()) return { ok: false, code: "EMAIL_NOT_CONFIGURED" };
  if (!ADDRESS.test(m.to)) return { ok: false, code: "EMAIL_RECIPIENT_INVALID" };
  const signal = AbortSignal.timeout(timeoutMs); // one deadline for token + send
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await graphToken(signal);
      if (!token) return { ok: false, code: "EMAIL_TOKEN_FAILED" };
      const res = await fetch(
        `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(env("MS_SENDER_ADDRESS"))}/sendMail`,
        {
          method: "POST",
          redirect: "manual",
          signal,
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            message: {
              subject: m.subject,
              body: { contentType: "HTML", content: m.html },
              toRecipients: [{ emailAddress: { address: m.to } }],
              replyTo: [{ emailAddress: { address: m.replyTo } }],
            },
            saveToSentItems: false,
          }),
        },
      );
      await res.text().catch(() => "");
      if (res.status === 202) return { ok: true };
      // A revoked or stale token: drop it and try once with a fresh one.
      if (res.status === 401 && attempt === 0) {
        cached = null;
        continue;
      }
      return { ok: false, code: `PROVIDER_REJECTED_${res.status}` };
    }
    return { ok: false, code: "PROVIDER_REJECTED_401" };
  } catch {
    return { ok: false, code: "PROVIDER_UNAVAILABLE" };
  }
}
