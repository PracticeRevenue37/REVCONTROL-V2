import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import Page from "@/pages/portal/Upload";

export const Route = createFileRoute("/app/upload")({
  head: () => ({
    meta: [
      { title: "Upload center · REVLENS" },
      { name: "description", content: "REVLENS: Upload center in your audit portal." },
      { property: "og:title", content: "Upload center · REVLENS" },
      { property: "og:description", content: "REVLENS: Upload center in your audit portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: UploadRoute,
});

function UploadRoute() {
  const nested = useRouterState({ select: (s) => s.location.pathname !== "/app/upload" });
  return nested ? <Outlet /> : <Page />;
}
