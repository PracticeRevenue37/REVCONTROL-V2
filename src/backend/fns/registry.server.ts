// Registry of backend services (ported edge functions). Loaded lazily per call.
type Mod = { getHandler: () => ((req: Request) => Response | Promise<Response>) | undefined };

const loaders: Record<string, () => Promise<Mod>> = {
  organizations: () => import("./organizations.server"),
  "report-pdf": () => import("./report-pdf.server"),
  "call-requests": () => import("./call-requests.server"),
  "summit-demo": () => import("./summit-demo.server"),
  enterprise: () => import("./enterprise.server"),
  "plan-interest": () => import("./plan-interest.server"),
  "npi-lookup": () => import("./npi-lookup.server"),
  contracts: () => import("./contracts.server"),
  "claim-scrubber": () => import("./claim-scrubber.server"),
  appeals: () => import("./appeals.server"),
  "audit-action": () => import("./audit-action.server"),
  "audit-worker": () => import("./audit-worker.server"),
  "baa-download": () => import("./baa-download.server"),
  billing: () => import("./billing.server"),
  "booking-webhook": () => import("./booking-webhook.server"),
  "chart-review": () => import("./chart-review.server"),
  connectors: () => import("./connectors.server"),
  "crm-sync": () => import("./crm-sync.server"),
  "daily-jobs": () => import("./daily-jobs.server"),
  "email-test": () => import("./email-test.server"),
  "get-download-url": () => import("./get-download-url.server"),
  "manage-users": () => import("./manage-users.server"),
  "parse-file": () => import("./parse-file.server"),
  "phi-rekey": () => import("./phi-rekey.server"),
  "refresh-reference": () => import("./refresh-reference.server"),
  "run-audit": () => import("./run-audit.server"),
  "send-email": () => import("./send-email.server"),
  "staging-data": () => import("./staging-data.server"),
  "start-audit": () => import("./start-audit.server"),
  tier2: () => import("./tier2.server"),
};

export async function runFunction(name: string, req: Request): Promise<Response> {
  const load = loaders[name];
  if (!load) return Response.json({ error: "Unknown service", code: "NOT_FOUND" }, { status: 404 });
  try {
    const { sensitiveServiceGuard } = await import("./_shared/security.server");
    const denied = await sensitiveServiceGuard(name, req);
    if (denied) return denied;
    const h = (await load()).getHandler();
    if (!h)
      return Response.json({ error: "Service unavailable", code: "UNAVAILABLE" }, { status: 503 });
    return await h(req);
  } catch (e) {
    // error type only (never message text, which may include file contents)
    console.error(
      JSON.stringify({ fn: name, code: "INTERNAL", type: e instanceof Error ? e.name : typeof e }),
    );
    return Response.json({ error: "Something went wrong", code: "INTERNAL" }, { status: 500 });
  }
}
