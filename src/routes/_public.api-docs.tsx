import { createFileRoute } from "@tanstack/react-router";
import ApiDocs from "@/pages/public/ApiDocs";
const title = "Organization API documentation · REVCONTROL",
  description =
    "REVCONTROL v1 API: organization-scoped published summaries, expiring aggregate PDF links and webhook contracts.";
export const Route = createFileRoute("/_public/api-docs")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ApiDocs,
});
