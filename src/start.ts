import { newCspNonce, securityHeaderList } from "./lib/security-headers";
import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { requestLogPath } from "./lib/request-log-path";

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) return next();
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error("REQUEST_FAILED");
    const obs = await import("./backend/fns/_shared/observability.server");
    await obs.captureError(obs.errorReport(error, "server", { kind: "request" }));
    await obs.recordServerError({
      source: "request",
      fn: requestLogPath(request.url),
      code: error instanceof Error ? error.name : "UNKNOWN",
    });
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// A fresh nonce per request goes into the router context (src/router.tsx passes it to the framework's
// inline scripts via ssr.nonce) and into the CSP header, so script-src needs no 'unsafe-inline'.
const securityHeaders = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) return next();
  const cspNonce = newCspNonce();
  const result = await next({ context: { cspNonce } });
  const headers = result.response.headers;
  for (const [name, value] of securityHeaderList(
    import.meta.env.VITE_BOOKING_URL,
    cspNonce,
    import.meta.env.DEV,
  ))
    headers.set(name, value);
  return result;
});

// One structured JSON log line per request: request id, role (never the name), path, duration, status.
const requestLog = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) return next();
  const started = Date.now();
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  let status: number | string = "error";
  try {
    const result = await next();
    status = result.response.status;
    result.response.headers.set("X-Request-Id", requestId);
    return result;
  } finally {
    const obs = await import("./backend/fns/_shared/observability.server");
    obs.logLine({
      kind: "request",
      request_id: requestId,
      role: obs.roleFromRequest(request),
      fn: `${request.method} ${requestLogPath(request.url)}`,
      duration_ms: Date.now() - started,
      result: status,
    });
  }
});

export const startInstance = createStart(() => ({
  requestMiddleware: [requestLog, securityHeaders, errorMiddleware, csrfMiddleware],
}));
