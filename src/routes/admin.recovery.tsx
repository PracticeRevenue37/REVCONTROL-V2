import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Checkbox, PageHeader, Loadable, Stat } from "@/components/ui";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { RecoveryCharts, RecoveryStats } from "@/components/recovery/RecoveryLedger";
import type { RecoverySummary } from "@/lib/recovery/types";

function AdminRecovery() {
  const [withTest, setWithTest] = useState(false);
  const q = useAsync(
    () => rpc<RecoverySummary>("recovery_admin_totals", { p_include_test: withTest }),
    [withTest],
  );
  return (
    <div className="space-y-4">
      <PageHeader
        title="Recovery across clients"
        subtitle="Aggregate totals for case studies. No practice names, claims or patient details."
      />
      <Checkbox
        label="Include Test practices"
        checked={withTest}
        onChange={(e) => setWithTest(e.target.checked)}
      />
      <Loadable state={q}>
        {(s) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Stat label="Clients with ledger lines" value={String(s.clients ?? 0)} />
              <Stat
                label="Clients with recoveries"
                value={String(s.clients_with_recoveries ?? 0)}
              />
            </div>
            <RecoveryStats s={s} />
            <RecoveryCharts s={s} />
          </>
        )}
      </Loadable>
    </div>
  );
}

const T = "Recovery totals · REVCONTROL",
  D = "REVCONTROL: aggregate money recovered across clients.";
export const Route = createFileRoute("/admin/recovery")({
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
  component: AdminRecovery,
});
