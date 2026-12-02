import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useLocation, useNavigate } from "@/lib/router-compat";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { rpc } from "@/lib/api";
import { Loadable } from "@/components/ui";
import { PortalClaimsRecovery } from "@/components/recovery/PortalClaimsRecovery";
function PortalRecovery() {
  const { ctx } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const gate = useAsync(() => ctx?.org_id ? rpc<boolean>("changes_0186_enabled", { p_org: ctx.org_id }) : Promise.resolve(false), [ctx?.org_id]);
  useEffect(() => { if (gate.data === true) nav(`/app/claims-recovery${location.search}${location.hash}`, { replace: true }); }, [gate.data, location.search, location.hash, nav]);
  return <Loadable state={gate}>{enabled => enabled ? null : <PortalClaimsRecovery />}</Loadable>;
}

const T = "Claims · REVCONTROL",
  D = "REVCONTROL: track identified, recovered and open dollars with payment evidence.";
export const Route = createFileRoute("/app/recovery")({
  head: () => ({
    meta: [
      { title: T },
      { name: "description", content: D },
      { property: "og:title", content: T },
      { property: "og:description", content: D },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PortalRecovery,
});
