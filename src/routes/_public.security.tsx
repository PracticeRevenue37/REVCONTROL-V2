import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/public/Security";

export const Route = createFileRoute("/_public/security")({
  head: () => ({ links: [{ rel: "canonical", href: "https://rcm-audit.lovable.app/security" }], meta: [{ title: 'Security · REVLENS' }, { name: "description", content: "REVLENS: How we protect your practice's data." }, { property: "og:title", content: 'Security · REVLENS' }, { property: "og:description", content: "REVLENS: How we protect your practice's data." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
