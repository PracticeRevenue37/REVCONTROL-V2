import { createFileRoute } from "@tanstack/react-router";
import Enterprise from "@/pages/portal/Enterprise";
const title = "Groups & partners · REVCONTROL",
  description = "REVCONTROL published group summaries, partner branding and organization API access.";
export const Route = createFileRoute("/app/enterprise")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Enterprise,
});
