import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/Reference";

export const Route = createFileRoute("/admin/reference")({
  head: () => ({
    meta: [
      { title: "Reference data · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Reference data for internal staff." },
      { property: "og:title", content: "Reference data · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Reference data for internal staff." },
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
