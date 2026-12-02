import { createFileRoute } from "@tanstack/react-router";
import { Loadable, Alert, PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { PracticeLetters } from "@/components/appeals/PracticeLetters";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";

function PortalAppeals() {
  const { ctx } = useAuth();
  const gate = useAsync(() => ctx?.org_id ? rpc<boolean>("changes_0186_enabled", { p_org: ctx.org_id }) : Promise.resolve(false), [ctx?.org_id]);
  return (
    <div>
      <PageHeader
        title="Appeals"
        subtitle="Turn recoverable denials into ready-to-send appeal letters and track what you win back."
      />
      {ctx?.org_id && <Loadable state={gate}>{ok => ok ? <PracticeLetters orgId={ctx.org_id ?? ""} /> : <Alert kind="info">Appeals are handled by your review team.</Alert>}</Loadable>}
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
