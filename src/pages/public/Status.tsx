import { useAsync, useInterval } from "@/lib/hooks";
import { Alert, Badge, Button, Loadable, PageHeader } from "@/components/ui";
import type { Incident } from "@/lib/product-operations";
type StatusData = {
  status: string;
  checkedAt: string;
  checks: Record<string, string>;
  incidents: Incident[];
};
type StatusResult = StatusData | { comingSoon: true };
const labels: Record<string, string> = {
  ok: "Operational",
  degraded: "Degraded",
  down: "Unavailable",
  not_configured: "Not configured",
  no_calls: "No calls yet",
};
export default function Status() {
  const state = useAsync(async (): Promise<StatusResult> => {
    const r = await fetch("/api/health", { cache: "no-store" });
    const data = await r.json();
    if (data.comingSoon === true) return { comingSoon: true };
    if (!data.checks) throw new Error("Status is currently unavailable.");
    return data as StatusData;
  }, []);
  useInterval(() => state.reload(true), 60000);
  return (
    <section className="mx-auto max-w-4xl px-4 py-10">
      <PageHeader
        title="REVCONTROL status"
        actions={
          <Button variant="secondary" onClick={() => state.reload()}>
            Refresh
          </Button>
        }
      />
      <Loadable state={state}>
        {(data) =>
          "comingSoon" in data ? (
            <h2 className="text-xl font-semibold">Status page coming soon</h2>
          ) : (
            <>
              <Alert title={labels[data.status] ?? "Status unavailable"}>
                Checked {new Date(data.checkedAt).toLocaleString()}
              </Alert>
              <dl className="my-6 divide-y divide-line">
                {Object.entries(data.checks).map(([key, value]) => (
                  <div key={key} className="flex items-center justify-between gap-4 py-4">
                    <dt className="capitalize">{key === "ai" ? "Direct AI service" : key}</dt>
                    <dd>
                      <Badge>{labels[value] ?? "Unavailable"}</Badge>
                    </dd>
                  </div>
                ))}
              </dl>
              <h2 className="mb-4 text-xl font-semibold">Incident notes</h2>
              {data.incidents.length === 0 ? (
                <p className="text-ink-muted">No incident notes posted.</p>
              ) : (
                <ol className="space-y-5">
                  {data.incidents.map((i) => (
                    <li key={i.id} className="border-b border-line pb-4">
                      <div className="flex flex-wrap gap-3">
                        <strong className="capitalize">{i.component}</strong>
                        <Badge>{i.status}</Badge>
                        <time>{new Date(i.created_at).toLocaleString()}</time>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap break-words">{i.note}</p>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )
        }
      </Loadable>
    </section>
  );
}
