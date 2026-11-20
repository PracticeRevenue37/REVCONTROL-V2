import { createFileRoute } from "@tanstack/react-router";
import StaffContracts from "@/pages/admin/Contracts";
const title = "Staff payer contracts · REVCONTROL",
  description =
    "REVCONTROL authorized contract review, calculation evidence and practice benchmark management.";
export const Route = createFileRoute("/admin/contracts")({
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
  component: StaffContracts,
});
