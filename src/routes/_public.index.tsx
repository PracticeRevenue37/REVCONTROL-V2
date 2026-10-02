import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/public/Home";

export const Route = createFileRoute("/_public/")({
  head: () => ({ meta: [{ title: 'Free Revenue Cycle Audit · UControl Billing' }, { name: "description", content: "Upload your practice's billing reports and get a free, scored revenue cycle audit." }, { property: "og:title", content: 'Free Revenue Cycle Audit · UControl Billing' }, { property: "og:description", content: "Upload your practice's billing reports and get a free, scored revenue cycle audit." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
