import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';

// Scheduled on the 3rd of each month. Returns counts only.
export const Route = createFileRoute('/api/public/jobs/monitoring-monthly')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const { runMonthlyMonitoring } = await import('@/backend/fns/monitoring.server');
        try {
          return Response.json(await runMonthlyMonitoring(supabaseAdmin));
        } catch {
          console.error('MONITORING_JOB_FAILED');
          return Response.json({ error: 'MONITORING_JOB_FAILED' }, { status: 500 });
        }
      },
    },
  },
});
