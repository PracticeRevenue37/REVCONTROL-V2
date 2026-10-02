import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Dashboard";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: 'Dashboard · UControl Billing' }, { name: "description", content: 'Dashboard in your audit portal.' }, { property: "og:title", content: 'Dashboard · UControl Billing' }, { property: "og:description", content: 'Dashboard in your audit portal.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <Page />,
});
