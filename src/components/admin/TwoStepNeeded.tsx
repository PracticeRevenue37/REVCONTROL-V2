import { ShieldCheck } from 'lucide-react';
import { Link } from '@/lib/router-compat';

/** Quiet empty state shown when protected admin data is not available (e.g. two-step verification off). No prompts — the admin enables it herself in Settings. */
export function TwoStepNeeded({ area }: { area: string }) {
  return (
    <div className="control-center">
      <div className="control-header"><div><p>Administration</p><h1>{area}</h1></div><ShieldCheck /></div>
      <section className="control-panel">
        <h2>No data to show</h2>
        <p className="control-caption mt-3">This data is not available right now.</p>
      </section>
    </div>
  );
}
