import { useAuth } from '@/lib/auth';
import { Navigate } from '@/lib/router-compat';
import { Spinner } from '@/components/ui';
import { ControlCenter } from './ControlCenter';
export function AdminDashboardGate() {
  const { ctx, loading } = useAuth();
  if (loading || !ctx) return <Spinner />;
  if (ctx.role !== 'admin') return <Navigate to="/admin/orgs" replace />;
  if (ctx.aal !== 'aal2') return <Navigate to="/mfa" replace />;
  return <ControlCenter />;
}
