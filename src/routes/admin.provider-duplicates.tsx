import { createFileRoute } from "@tanstack/react-router";
import { RequireInternal } from "@/components/layout/Guards";
import Page from "@/pages/admin/ProviderDuplicates";

export const Route = createFileRoute("/admin/provider-duplicates")({
  head: () => ({
    meta: [
      { title: "Duplicate providers · REVCONTROL" },
      { name: "description", content: "REVCONTROL: merge duplicate provider records." },
      { property: "og:title", content: "Duplicate providers · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: merge duplicate provider records." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireInternal roles={["admin"]}>
      <Page />
    </RequireInternal>
  ),
});
