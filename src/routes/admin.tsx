import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { RequireAuth, RequireInternal } from "@/components/layout/Guards";

export const Route = createFileRoute("/admin")({
  ssr: false,
  component: () => (
    <RequireAuth>
      <RequireInternal>
        <AdminLayout />
      </RequireInternal>
    </RequireAuth>
  ),
});
