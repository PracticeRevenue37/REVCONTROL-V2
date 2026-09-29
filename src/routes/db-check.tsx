import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getExternalSupabase } from "@/lib/external-supabase";

export const Route = createFileRoute("/db-check")({
  head: () => ({
    meta: [
      { title: "Database Check — RCM Audit Platform" },
      { name: "description", content: "Verify the connection to the RCM reference database." },
      { property: "og:title", content: "Database Check — RCM Audit Platform" },
      { property: "og:description", content: "Verify the connection to the RCM reference database." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DbCheck,
});

type Status = { state: "loading" } | { state: "ok" } | { state: "error"; message: string };

function DbCheck() {
  const [status, setStatus] = useState<Status>({ state: "loading" });

  useEffect(() => {
    getExternalSupabase()
      .from("ref_carc_rarc")
      .select("*")
      .limit(1)
      .then(({ error }) => {
        setStatus(error ? { state: "error", message: error.message } : { state: "ok" });
      }, (e: unknown) => setStatus({ state: "error", message: e instanceof Error ? e.message : String(e) }));
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center">
        <h1 className="mb-4 text-xl font-semibold">Database check</h1>
        {status.state === "loading" && <p className="text-muted-foreground">Checking…</p>}
        {status.state === "ok" && <p className="text-lg font-medium">Connected ✅</p>}
        {status.state === "error" && (
          <p className="break-words font-mono text-sm text-destructive">{status.message}</p>
        )}
      </div>
    </main>
  );
}
