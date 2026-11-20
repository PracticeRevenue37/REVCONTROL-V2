import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/app-env";
import Page from "@/pages/public/Signup";

export const Route = createFileRoute("/_public/signup")({
  head: () => ({
    links: [{ rel: "canonical", href: canonical("/signup") }],
    meta: [
      { title: "Sign up · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Create your audit portal account." },
      { property: "og:title", content: "Sign up · REVCONTROL" },
      { property: "og:description", content: "REVCONTROL: Create your audit portal account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Page />,
});
