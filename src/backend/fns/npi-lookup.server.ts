// Group NPI pre-fill for the setup wizard: public NPPES registry (API v2.1) only. Sends the NPI and nothing else.
// A convenience, never a gate: every refusal, timeout or miss answers "not found" so setup continues.
import { validNpi } from "@/lib/npi";
import { mapNppes, REGISTRY_NOT_FOUND } from "@/lib/npi-registry";
import { authenticatedSecurity, takeRate } from "./_shared/security.server";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function getHandler() {
  return async (req: Request) => {
    const auth = await authenticatedSecurity(req);
    if (!auth?.ctx.org_id || !["practice_owner", "practice_member"].includes(auth.ctx.role ?? ""))
      return json({ error: "Not allowed" }, 403);
    const npi = await req
      .json()
      .then((b: { npi?: unknown }) => (typeof b?.npi === "string" ? b.npi.trim() : ""))
      .catch(() => "");
    if (!validNpi(npi)) return json(REGISTRY_NOT_FOUND);
    if (!(await takeRate(`npi-lookup:${auth.ctx.org_id}`, 30, 3600))) return json(REGISTRY_NOT_FOUND);
    try {
      const res = await fetch(`https://npiregistry.cms.hhs.gov/api/?version=2.1&number=${npi}`, {
        signal: AbortSignal.timeout(5000),
      });
      return json(res.ok ? mapNppes(await res.json()) : REGISTRY_NOT_FOUND);
    } catch {
      return json(REGISTRY_NOT_FOUND);
    }
  };
}
