import { createFileRoute } from "@tanstack/react-router";
import { AdminDashboardGate } from "@/components/admin/AdminDashboardGate";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Admin Control Center · REVCONTROL" },
      {
        name: "description",
        content:
          "REVCONTROL: Aggregate operations, service health and access monitoring for administrators.",
      },
      { property: "og:title", content: "Admin Control Center · REVCONTROL" },
      {
        property: "og:description",
        content:
          "REVCONTROL: Aggregate operations, service health and access monitoring for administrators.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminDashboardGate,
});
