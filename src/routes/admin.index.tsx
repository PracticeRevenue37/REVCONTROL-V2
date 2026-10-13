import { createFileRoute } from "@tanstack/react-router";
import { AdminDashboardGate } from "@/components/admin/AdminDashboardGate";

export const Route = createFileRoute("/admin/")({
  head: () => ({ meta: [{ title: 'Admin Control Center · UControl Billing' }, { name: "description", content: 'Aggregate operations, service health and access monitoring for administrators.' }, { property: "og:title", content: 'Admin Control Center · UControl Billing' }, { property: "og:description", content: 'Aggregate operations, service health and access monitoring for administrators.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: AdminDashboardGate,
});
