import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/Prompts";

export const Route = createFileRoute("/admin/prompts")({
  head: () => ({
    meta: [
      { title: "Prompts · REVLENS" },
      { name: "description", content: "REVLENS: Prompts for internal staff." },
      { property: "og:title", content: "Prompts · REVLENS" },
      { property: "og:description", content: "REVLENS: Prompts for internal staff." },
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
