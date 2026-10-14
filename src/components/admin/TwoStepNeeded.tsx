import { ShieldCheck } from 'lucide-react';
import { Link } from '@/lib/router-compat';

/** Shown instead of redirecting to the code screen when two-step verification is not turned on yet. */
export function TwoStepNeeded({ area }: { area: string }) {
  return (
    <div className="control-center">
      <div className="control-header"><div><p>Administration</p><h1>{area}</h1></div><ShieldCheck /></div>
      <section className="control-panel">
        <h2>Turn on two-step verification to see this data</h2>
        <p className="control-caption mt-3">
          This area shows protected practice data, so it needs two-step verification. Turn it on in Settings, then sign out and sign in again with your 6-digit code.
        </p>
        <div className="control-dialog-actions"><Link to="/admin/settings">Open Settings → Two-step verification</Link></div>
      </section>
    </div>
  );
}
