import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/AuditLog";

export const Route = createFileRoute("/admin/audit-log")({
  head: () => ({
    meta: [
      { title: "Audit log · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Audit log for internal staff." },
      { property: "og:title", content: "Audit log · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Audit log for internal staff." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireInternal roles={["admin"]}>
      <Page />
    </RequireInternal>
  ),
});
