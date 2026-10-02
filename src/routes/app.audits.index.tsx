import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Audits";

export const Route = createFileRoute("/app/audits/")({
  head: () => ({ meta: [{ title: 'Audits · UControl Billing' }, { name: "description", content: 'Audits in your audit portal.' }, { property: "og:title", content: 'Audits · UControl Billing' }, { property: "og:description", content: 'Audits in your audit portal.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <Page />,
});
