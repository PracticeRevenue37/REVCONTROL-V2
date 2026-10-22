import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/public/SampleReport";

export const Route = createFileRoute("/_public/sample-report/")({
  head: () => ({ links: [{ rel: "canonical", href: "https://rcm-audit.lovable.app/sample-report" }], meta: [{ title: 'Sample RCM & A/R Audit · UControl Billing' }, { name: "description", content: 'Explore a fictional 23-page hearing practice revenue cycle and accounts receivable audit.' }, { property: "og:title", content: 'Sample RCM & A/R Audit · UControl Billing' }, { property: "og:description", content: 'Explore a fictional 23-page hearing practice revenue cycle and accounts receivable audit.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
