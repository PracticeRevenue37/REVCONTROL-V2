import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/public/Login";

export const Route = createFileRoute("/_public/login")({
  head: () => ({ links: [{ rel: "canonical", href: "https://rcm-audit.lovable.app/login" }], meta: [{ title: 'Log in · REVLENS' }, { name: "description", content: 'REVLENS: Log in to your audit portal.' }, { property: "og:title", content: 'Log in · REVLENS' }, { property: "og:description", content: 'REVLENS: Log in to your audit portal.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
