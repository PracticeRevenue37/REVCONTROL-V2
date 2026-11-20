import { createFileRoute } from "@tanstack/react-router";
import WhatsNew from "@/pages/portal/WhatsNew";
const title = "What's new · REVCONTROL",
  description = "REVCONTROL product updates and practice feedback.";
export const Route = createFileRoute("/app/whats-new")({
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
  component: WhatsNew,
});
