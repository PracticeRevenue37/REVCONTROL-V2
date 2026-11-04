import type { SupabaseClient } from '@supabase/supabase-js';
import { leieAdvance } from './refresh-reference.server';
import { samAdvance } from './sam-reference.server';
import { recordOp } from './_shared/ops-events.server';
import { sendAlert } from './_shared/alerts.server';

/** Called by the minute worker, including when the audit queue is empty. */
export async function advanceReferences(db: SupabaseClient) {
  for (const [dataset, advance] of [['leie', leieAdvance], ['sam', samAdvance]] as const) {
    try {
      const result = await advance(db);
      if (result?.done) await recordOp(`cron_${dataset}`, true);
    } catch {
      await recordOp(`cron_${dataset}`, false, `${dataset.toUpperCase()}_RELOAD_FAILED`);
      await sendAlert(db, 'reference_reload_failed', 'An exclusion list reload failed; the previous complete list remains in use.', 'reference_reload_failed').catch(() => null);
    }
  }
}