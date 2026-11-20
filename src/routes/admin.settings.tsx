import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/AdvancedSettings";

export const Route = createFileRoute("/admin/settings")({
  head: () => ({
    meta: [
      { title: "Admin settings · REVCONTROL" },
      {
        name: "description",
        content: "REVCONTROL: Secure administrative settings and integration availability.",
      },
      { property: "og:title", content: "Admin settings · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: Secure administrative settings and integration availability.",
      },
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
