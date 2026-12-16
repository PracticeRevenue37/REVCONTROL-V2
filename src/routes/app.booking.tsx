import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/portal/Booking";

export const Route = createFileRoute("/app/booking")({
  head: () => ({
    meta: [
      { title: "Your call · REVCONTROL" },
      {
        name: "description",
        content: "REVCONTROL: Your booked review call.",
      },
      { property: "og:title", content: "Your call · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: Your booked review call.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Page />,
});
