import { createFileRoute } from "@tanstack/react-router";
import { Alert, Loadable } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { rpc } from "@/lib/api";
import { PortalClaimsRecovery } from "@/components/recovery/PortalClaimsRecovery";
function ClaimsRecovery() {
  const { ctx } = useAuth();
  const enabled = useAsync(() => ctx?.org_id ? rpc<boolean>("changes_0186_enabled", { p_org: ctx.org_id }) : Promise.resolve(false), [ctx?.org_id]);
  return <Loadable state={enabled}>{ok => ok ? <PortalClaimsRecovery /> : <Alert kind="info">This Claims address is not enabled for your practice.</Alert>}</Loadable>;
}
export const Route = createFileRoute("/app/claims-recovery")({
  head: () => ({ meta: [{ title: "Claims recovery · RevControl" }, { name: "description", content: "Track audit recovery with recorded payment evidence." }, { property: "og:title", content: "Claims recovery · RevControl" }, { property: "og:description", content: "Track audit recovery with recorded payment evidence." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: ClaimsRecovery,
});
