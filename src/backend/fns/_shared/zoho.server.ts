// Zoho CRM: default uses the Lovable connector gateway; ZOHO_MODE=direct uses direct Zoho OAuth.
// Missing credentials for the active mode switch CRM features off (health reports not_configured).
export const ZOHO_GATEWAY = "https://connector-gateway.lovable.dev/zoho_crm";
export type ZohoMode = "gateway" | "direct";

const DEFAULT_ACCOUNTS_URL = "https://accounts.zoho.com";
const DEFAULT_API_URL = "https://www.zohoapis.com";

export function zohoMode(): ZohoMode {
  return (process.env["ZOHO_MODE"] ?? "").trim().toLowerCase() === "direct" ? "direct" : "gateway";
}

function zohoAccountsUrl(): string {
  return (process.env["ZOHO_ACCOUNTS_URL"] || DEFAULT_ACCOUNTS_URL).replace(/\/+$/, "");
}

function zohoApiUrl(): string {
  return (process.env["ZOHO_API_URL"] || DEFAULT_API_URL).replace(/\/+$/, "");
}

export function zohoConfigured(): boolean {
  if (zohoMode() === "direct") {
    return !!(
      process.env["ZOHO_CLIENT_ID"] &&
      process.env["ZOHO_CLIENT_SECRET"] &&
      process.env["ZOHO_REFRESH_TOKEN"]
    );
  }
  return !!(process.env["LOVABLE_API_KEY"] && process.env["ZOHO_CRM_API_KEY"]);
}

export function zohoHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
    "X-Connection-Api-Key": process.env["ZOHO_CRM_API_KEY"] ?? "",
    "Content-Type": "application/json",
  };
}

let cachedToken: { token: string; expiresAt: number; cacheKey: string } | null = null;

export function clearZohoTokenCache(): void {
  cachedToken = null;
}

async function directAccessToken(): Promise<string> {
  const clientId = process.env["ZOHO_CLIENT_ID"] ?? "";
  const clientSecret = process.env["ZOHO_CLIENT_SECRET"] ?? "";
  const refreshToken = process.env["ZOHO_REFRESH_TOKEN"] ?? "";
  const accounts = zohoAccountsUrl();
  const cacheKey = `${accounts}|${clientId}|${refreshToken.slice(-8)}`;
  if (cachedToken && cachedToken.cacheKey === cacheKey && cachedToken.expiresAt > Date.now()) {
    return cachedToken.token;
  }
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "refresh_token",
  });
  const res = await fetch(`${accounts}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`ZOHO_OAUTH_${res.status}`);
  const j = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!j.access_token) throw new Error("ZOHO_OAUTH_NO_TOKEN");
  const ttlMs = Math.max(30, (Number(j.expires_in) || 3600) - 60) * 1000;
  cachedToken = { token: j.access_token, expiresAt: Date.now() + ttlMs, cacheKey };
  return j.access_token;
}

/** Calls Zoho CRM v6 via connector gateway (default) or direct OAuth (ZOHO_MODE=direct). */
export async function zohoRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const p = path.startsWith("/") ? path : `/${path}`;
  const headers = new Headers(init.headers);
  if (zohoMode() === "direct") {
    const token = await directAccessToken();
    headers.set("Authorization", `Zoho-oauthtoken ${token}`);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    return fetch(`${zohoApiUrl()}/crm/v6${p}`, { ...init, headers });
  }
  for (const [k, v] of Object.entries(zohoHeaders())) {
    if (!headers.has(k)) headers.set(k, v);
  }
  return fetch(`${ZOHO_GATEWAY}${p}`, { ...init, headers });
}

/** Real connection state: not_configured | ok | down. Read-only, no Zoho records touched. */
export async function zohoStatus(): Promise<"ok" | "down" | "not_configured"> {
  if (!zohoConfigured()) return "not_configured";
  try {
    if (zohoMode() === "direct") {
      const r = await zohoRequest("/users?type=CurrentUser", { method: "GET" });
      return r.ok ? "ok" : "down";
    }
    const r = await fetch("https://connector-gateway.lovable.dev/api/v1/verify_credentials", {
      method: "POST",
      headers: zohoHeaders(),
    });
    if (!r.ok) return "down";
    const j = (await r.json().catch(() => ({}))) as { outcome?: string };
    return j.outcome === "failed" ? "down" : "ok";
  } catch {
    return "down";
  }
}
