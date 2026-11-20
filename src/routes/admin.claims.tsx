import { createFileRoute } from "@tanstack/react-router";
import StaffClaims from "@/pages/admin/Claims";
const title = "Staff claim scrubber · REVCONTROL",
  description = "REVCONTROL authorized staff claim-risk review and correction worklist.";
export const Route = createFileRoute("/admin/claims")({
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
  component: StaffClaims,
});
