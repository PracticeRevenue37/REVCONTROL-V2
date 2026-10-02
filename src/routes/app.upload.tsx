import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Upload";

export const Route = createFileRoute("/app/upload")({
  head: () => ({ meta: [{ title: 'Upload center · UControl Billing' }, { name: "description", content: 'Upload center in your audit portal.' }, { property: "og:title", content: 'Upload center · UControl Billing' }, { property: "og:description", content: 'Upload center in your audit portal.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <Page />,
});
