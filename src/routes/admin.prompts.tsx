import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/Prompts";

export const Route = createFileRoute("/admin/prompts")({
  head: () => ({
    meta: [
      { title: "Prompts · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Prompts for internal staff." },
      { property: "og:title", content: "Prompts · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Prompts for internal staff." },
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
