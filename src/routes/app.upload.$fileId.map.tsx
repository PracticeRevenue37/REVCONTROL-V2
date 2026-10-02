import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/ColumnMap";

export const Route = createFileRoute("/app/upload/$fileId/map")({
  head: () => ({ meta: [{ title: 'Map columns · UControl Billing' }, { name: "description", content: 'Map columns in your audit portal.' }, { property: "og:title", content: 'Map columns · UControl Billing' }, { property: "og:description", content: 'Map columns in your audit portal.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <Page />,
});
