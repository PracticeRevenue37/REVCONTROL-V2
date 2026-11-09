import { createFileRoute } from "@tanstack/react-router";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { RequireAuth, RequirePractice } from "@/components/layout/Guards";

export const Route = createFileRoute("/app")({
  ssr: false,
  component: () => (
    <RequireAuth>
      <RequirePractice>
        <PortalLayout />
      </RequirePractice>
    </RequireAuth>
  ),
});
