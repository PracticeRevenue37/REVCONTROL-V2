import { useAuth } from '@/lib/auth';
import { Navigate } from '@/lib/router-compat';
import { Spinner } from '@/components/ui';
import { ControlCenter } from './ControlCenter';
import { allowControlCenter } from '@/lib/admin/control-center';
import { TwoStepNeeded } from './TwoStepNeeded';
export function AdminDashboardGate() {
  const { ctx, loading } = useAuth();
  if (loading || !ctx) return <Spinner />;
  if (ctx.role !== 'admin') return <Navigate to="/admin/orgs" replace />;
  // No forced code screen: the sign-in code is only asked once the admin turns it on in Settings.
  if (!allowControlCenter(ctx.role, ctx.aal)) return <TwoStepNeeded area="Admin Control Center" />;
  return <ControlCenter />;
}
