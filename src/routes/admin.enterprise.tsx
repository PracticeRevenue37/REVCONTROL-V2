import { createFileRoute } from "@tanstack/react-router";
import Enterprise from "@/pages/portal/Enterprise";
const title = "Enterprise administration · REVCONTROL",
  description =
    "REVCONTROL staff administration for groups, partners and delegated published-summary access.";
export const Route = createFileRoute("/admin/enterprise")({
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
