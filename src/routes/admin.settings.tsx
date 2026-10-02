import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/EngineSettings";

export const Route = createFileRoute("/admin/settings")({
  head: () => ({ meta: [{ title: 'Engine settings · UControl Billing' }, { name: "description", content: 'Engine settings for internal staff.' }, { property: "og:title", content: 'Engine settings · UControl Billing' }, { property: "og:description", content: 'Engine settings for internal staff.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <RequireInternal roles={["admin"]}><Page /></RequireInternal>,
});
