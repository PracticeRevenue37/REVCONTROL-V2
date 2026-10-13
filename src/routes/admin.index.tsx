import { createFileRoute } from "@tanstack/react-router";
import { AdminDashboardGate } from "@/components/admin/AdminDashboardGate";

export const Route = createFileRoute("/admin/")({
  head: () => ({ meta: [{ title: 'Admin dashboard · UControl Billing' }, { name: "description", content: 'Admin dashboard for internal staff.' }, { property: "og:title", content: 'Admin dashboard · UControl Billing' }, { property: "og:description", content: 'Admin dashboard for internal staff.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: AdminDashboardGate,
});
