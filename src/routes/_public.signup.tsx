import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/public/Signup";

export const Route = createFileRoute("/_public/signup")({
  head: () => ({ links: [{ rel: "canonical", href: "https://rcm-audit.lovable.app/signup" }], meta: [{ title: 'Sign up · REVLENS' }, { name: "description", content: 'REVLENS: Create your audit portal account.' }, { property: "og:title", content: 'Sign up · REVLENS' }, { property: "og:description", content: 'REVLENS: Create your audit portal account.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
