import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RCM Audit Platform" },
      { name: "description", content: "Revenue cycle management audit platform." },
      { property: "og:title", content: "RCM Audit Platform" },
      { property: "og:description", content: "Revenue cycle management audit platform." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background">
      <h1 className="text-3xl font-semibold text-foreground">RCM Audit Platform</h1>
    </main>
  );
}
