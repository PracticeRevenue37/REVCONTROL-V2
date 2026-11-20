import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/admin/OrgDetail";

export const Route = createFileRoute("/admin/orgs/$orgId")({
  head: () => ({
    meta: [
      { title: "Organization · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Organization for internal staff." },
      { property: "og:title", content: "Organization · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Organization for internal staff." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
