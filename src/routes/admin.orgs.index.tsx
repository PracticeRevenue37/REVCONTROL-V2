import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/admin/Orgs";

export const Route = createFileRoute("/admin/orgs/")({
  head: () => ({ meta: [{ title: 'Organizations · UControl Billing' }, { name: "description", content: 'Organizations for internal staff.' }, { property: "og:title", content: 'Organizations · UControl Billing' }, { property: "og:description", content: 'Organizations for internal staff.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <Page />,
});
