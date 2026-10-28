import { securityHeaderList } from './lib/security-headers';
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
  for (const [name, value] of securityHeaderList(import.meta.env.VITE_BOOKING_URL)) headers.set(name, value);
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
