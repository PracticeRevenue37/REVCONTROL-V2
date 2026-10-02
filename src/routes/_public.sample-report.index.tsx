import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/public/SampleReport";

export const Route = createFileRoute("/_public/sample-report/")({
  head: () => ({ meta: [{ title: 'Sample audit report · UControl Billing' }, { name: "description", content: 'See an example revenue cycle audit report for a fictional practice.' }, { property: "og:title", content: 'Sample audit report · UControl Billing' }, { property: "og:description", content: 'See an example revenue cycle audit report for a fictional practice.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
