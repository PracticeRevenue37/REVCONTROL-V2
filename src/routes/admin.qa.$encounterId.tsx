import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/QaReview";

export const Route = createFileRoute("/admin/qa/$encounterId")({
  head: () => ({ meta: [{ title: 'QA review · UControl Billing' }, { name: "description", content: 'QA review for internal staff.' }, { property: "og:title", content: 'QA review · UControl Billing' }, { property: "og:description", content: 'QA review for internal staff.' }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <RequireInternal roles={["coder", "admin"]}><Page /></RequireInternal>,
});
