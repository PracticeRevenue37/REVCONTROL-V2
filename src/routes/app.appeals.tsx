import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { AppealsWorkbench } from "@/components/appeals/AppealsWorkbench";

function PortalAppeals() {
  const { ctx } = useAuth();
  return (
    <div>
      <PageHeader
        title="Appeals"
        subtitle="Turn recoverable denials into ready-to-send appeal letters and track what you win back."
      />
      {ctx?.org_id && <AppealsWorkbench orgId={ctx.org_id} />}
    </div>
  );
}

export const Route = createFileRoute("/app/appeals")({
  head: () => ({
    meta: [
      { title: "Appeals · REVCONTROL" },
      {
        name: "description",
        content: "REVCONTROL: appeal letters and status tracking for recoverable denials.",
      },
      { property: "og:title", content: "Appeals · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: appeal letters and status tracking for recoverable denials.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PortalAppeals,
});
