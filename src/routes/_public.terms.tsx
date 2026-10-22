import { createFileRoute } from "@tanstack/react-router";
import { Terms as Page } from "@/pages/public/Legal";

export const Route = createFileRoute("/_public/terms")({
  head: () => ({ links: [{ rel: "canonical", href: "https://rcm-audit.lovable.app/terms" }], meta: [{ title: 'Terms of service · UControl Billing' }, { name: "description", content: 'Our terms of service.' }, { property: "og:title", content: 'Terms of service · UControl Billing' }, { property: "og:description", content: 'Our terms of service.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
