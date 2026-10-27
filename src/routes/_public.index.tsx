import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/public/Home";

export const Route = createFileRoute("/_public/")({
  head: () => ({ links: [{ rel: "canonical", href: "https://rcm-audit.lovable.app/" }], meta: [{ title: 'REVLENS — Find the Revenue Your Claims Leave Behind' }, { name: "description", content: "REVLENS: Upload your practice's billing reports and get a free, scored revenue cycle audit." }, { property: "og:title", content: 'REVLENS — Find the Revenue Your Claims Leave Behind' }, { property: "og:description", content: "REVLENS: Upload your practice's billing reports and get a free, scored revenue cycle audit." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <Page />,
});
