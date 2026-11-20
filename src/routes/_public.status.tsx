import { createFileRoute } from "@tanstack/react-router";
import Status from "@/pages/public/Status";
const title = "Service status · REVCONTROL",
  description = "REVCONTROL component health and public incident updates.";
export const Route = createFileRoute("/_public/status")({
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
  component: Status,
});
