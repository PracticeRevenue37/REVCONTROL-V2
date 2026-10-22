import { createFileRoute } from "@tanstack/react-router";
import { Reset as Page } from "@/pages/public/Reset";

export const Route = createFileRoute("/_public/reset")({
  head: () => ({ links: [{ rel: "canonical", href: "https://rcm-audit.lovable.app/reset" }], meta: [{ title: 'Reset password · UControl Billing' }, { name: "description", content: 'Request a password reset link.' }, { property: "og:title", content: 'Reset password · UControl Billing' }, { property: "og:description", content: 'Request a password reset link.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
