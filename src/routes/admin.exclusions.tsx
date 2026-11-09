import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/Exclusions";

export const Route = createFileRoute("/admin/exclusions")({
  head: () => ({
    meta: [
      { title: "Exclusions · REVLENS" },
      { name: "description", content: "REVLENS: Exclusions for internal staff." },
      { property: "og:title", content: "Exclusions · REVLENS" },
      { property: "og:description", content: "REVLENS: Exclusions for internal staff." },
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
