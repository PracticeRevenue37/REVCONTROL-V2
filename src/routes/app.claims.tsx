import { createFileRoute } from "@tanstack/react-router";
import Claims from "@/pages/portal/Claims";
const title = "Claim scrubber · REVCONTROL",
  description = "REVCONTROL rules-only pre-submission claim risk worklist and suggested corrections.";
export const Route = createFileRoute("/app/claims")({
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
  component: Claims,
});
