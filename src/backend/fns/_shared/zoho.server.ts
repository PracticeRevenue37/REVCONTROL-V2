// Zoho CRM through the Lovable connector gateway (linked workspace connection).
// No Zoho keys live in this app: the gateway holds the OAuth token. Missing link => feature off.
export const ZOHO_GATEWAY = "https://connector-gateway.lovable.dev/zoho_crm";

export function zohoConfigured(): boolean {
  return !!(process.env["LOVABLE_API_KEY"] && process.env["ZOHO_CRM_API_KEY"]);
}

export function zohoHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
    "X-Connection-Api-Key": process.env["ZOHO_CRM_API_KEY"] ?? "",
    "Content-Type": "application/json",
  };
}

/** Real connection state: not_configured | ok | down. Read-only, no Zoho records touched. */
export async function zohoStatus(): Promise<"ok" | "down" | "not_configured"> {
  if (!zohoConfigured()) return "not_configured";
  try {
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
