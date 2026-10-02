import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Settings";

export const Route = createFileRoute("/app/settings")({
  head: () => ({ meta: [{ title: 'Settings · UControl Billing' }, { name: "description", content: 'Settings in your audit portal.' }, { property: "og:title", content: 'Settings · UControl Billing' }, { property: "og:description", content: 'Settings in your audit portal.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <Page />,
});
