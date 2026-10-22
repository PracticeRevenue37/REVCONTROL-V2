import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/public/Security";

export const Route = createFileRoute("/_public/security")({
  head: () => ({ links: [{ rel: "canonical", href: "https://rcm-audit.lovable.app/security" }], meta: [{ title: 'Security · UControl Billing' }, { name: "description", content: "How we protect your practice's data." }, { property: "og:title", content: 'Security · UControl Billing' }, { property: "og:description", content: "How we protect your practice's data." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
