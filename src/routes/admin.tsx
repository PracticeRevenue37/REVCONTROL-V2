import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { RequireAuth, RequireInternal } from "@/components/layout/Guards";
import { useAuth } from "@/lib/auth";
import { CODER_WORK_PATHS, coderCanOpenStaffPath } from "@/lib/auth-roles";
import { Navigate, useLocation } from "@/lib/router-compat";

export const Route = createFileRoute("/admin")({
  ssr: false,
  component: () => (
    <RequireAuth>
      <RequireInternal>
        <StaffWorkspace />
      </RequireInternal>
    </RequireAuth>
  ),
});

function StaffWorkspace() {
  const { ctx } = useAuth();
  const { pathname } = useLocation();
  if (ctx?.role === "coder" && !coderCanOpenStaffPath(pathname))
    return <Navigate key={pathname} to={CODER_WORK_PATHS[0]} replace />;
  return <AdminLayout />;
}
