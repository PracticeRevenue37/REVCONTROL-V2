import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/Reference";

export const Route = createFileRoute("/admin/reference")({
  head: () => ({
    meta: [
      { title: "Reference data · REVLENS" },
      { name: "description", content: "REVLENS: Reference data for internal staff." },
      { property: "og:title", content: "Reference data · REVLENS" },
      { property: "og:description", content: "REVLENS: Reference data for internal staff." },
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
