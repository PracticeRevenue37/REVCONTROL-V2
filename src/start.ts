import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error('REQUEST_FAILED');
    const obs = await import('./backend/fns/_shared/observability.server');
    await obs.captureError(obs.errorReport(error, 'server', { kind: 'request' }));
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

const securityHeaders = createMiddleware().server(async ({ next }) => {
  const result = await next();
  const headers = result.response.headers;
  headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https:; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  return result;
});

// One structured JSON log line per request: request id, role (never the name), path, duration, status.
const requestLog = createMiddleware().server(async ({ next, request }) => {
  const started = Date.now();
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID();
  let status: number | string = 'error';
  try {
    const result = await next();
    status = result.response.status;
    result.response.headers.set('X-Request-Id', requestId);
    return result;
  } finally {
    const obs = await import('./backend/fns/_shared/observability.server');
    obs.logLine({ kind: 'request', request_id: requestId, role: obs.roleFromRequest(request), fn: `${request.method} ${new URL(request.url).pathname}`, duration_ms: Date.now() - started, result: status });
  }
});

export const startInstance = createStart(() => ({
  requestMiddleware: [requestLog, securityHeaders, errorMiddleware, csrfMiddleware],
}));
