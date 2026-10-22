import { createFileRoute } from "@tanstack/react-router";
import { Privacy as Page } from "@/pages/public/Legal";

export const Route = createFileRoute("/_public/privacy")({
  head: () => ({ links: [{ rel: "canonical", href: "https://rcm-audit.lovable.app/privacy" }], meta: [{ title: 'Privacy policy · UControl Billing' }, { name: "description", content: 'Our privacy policy.' }, { property: "og:title", content: 'Privacy policy · UControl Billing' }, { property: "og:description", content: 'Our privacy policy.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
