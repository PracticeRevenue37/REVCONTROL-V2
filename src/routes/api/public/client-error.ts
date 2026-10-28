import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

// Browser error reports. The server scrubs again and forwards to Sentry with the server-only SENTRY_DSN.
const Body = z.object({
  message: z.string().max(1000),
  type: z.string().max(100).optional(),
  stack: z.string().max(8000).optional(),
  url: z.string().max(500).optional(),
});

export const Route = createFileRoute('/api/public/client-error')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const text = await request.text();
        if (text.length > 12000) return new Response(null, { status: 413 });
        let parsed;
        try { parsed = Body.safeParse(JSON.parse(text)); } catch { return new Response(null, { status: 400 }); }
        if (!parsed.success) return new Response(null, { status: 400 });
        const { captureError, roleFromRequest } = await import('@/backend/fns/_shared/observability.server');
        await captureError({ ...parsed.data, source: 'browser', tags: { role: roleFromRequest(request) } });
        return new Response(null, { status: 204 });
      },
    },
  },
});
