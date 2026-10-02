import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Onboarding";

export const Route = createFileRoute("/app/onboarding")({
  head: () => ({ meta: [{ title: 'Practice setup · UControl Billing' }, { name: "description", content: 'Practice setup in your audit portal.' }, { property: "og:title", content: 'Practice setup · UControl Billing' }, { property: "og:description", content: 'Practice setup in your audit portal.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <Page />,
});
