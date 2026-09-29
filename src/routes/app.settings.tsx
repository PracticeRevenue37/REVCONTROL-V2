import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useOrgContext, friendlyDbError } from "@/lib/onboarding";
import { AppShell, ErrorMsg, btnOutline } from "@/components/onboarding/ui";
import { fmtDateTime } from "@/lib/audit-format";

const T = "Settings | RCM Audit Platform";
const D = "Your account and practice settings.";

export const Route = createFileRoute("/app/settings")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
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
  component: SettingsPage,
});

const EVENTS: Record<string, string> = {
  signed_up: "Signed up",
  baa_signed: "BAA signed",
  data_uploaded: "Data uploaded",
  report_delivered: "Report delivered",
};

const CHIP: Record<string, string> = {
  pending: "bg-muted text-muted-foreground border-border",
  sent: "bg-green-100 text-green-900 border-green-300",
  skipped: "bg-amber-100 text-amber-900 border-amber-300",
  failed: "bg-red-100 text-red-900 border-red-300",
};

type Row = { id?: string; event?: string; status?: string; note?: string | null; at?: string };

function SettingsPage() {
  const ctx = useOrgContext();
  const orgId = ctx.state === "ready" ? ctx.orgId : null;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    if (!orgId) return;
    const { data, error } = await supabase
      .from("crm_sync_log")
      .select("*")
      .eq("org_id", orgId)
      .order("at", { ascending: false })
      .limit(10);
    if (error) setErr(friendlyDbError(error));
    else { setErr(null); setRows((data ?? []) as Row[]); }
  }, [orgId]);

  useEffect(() => { load(); }, [load]);

  const syncNow = async () => {
    setSyncing(true);
    try { await supabase.functions.invoke("crm-sync"); } catch { /* ignore */ }
    await load();
    setSyncing(false);
  };

  return (
    <AppShell>
      <h1 className="text-3xl font-bold">Settings</h1>
      {ctx.state === "error" && <div className="mt-6"><ErrorMsg msg={ctx.message} /></div>}
      <section className="mt-6 max-w-3xl rounded-lg border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">CRM sync status</h2>
          <button className={btnOutline} onClick={syncNow} disabled={syncing || !orgId}>
            {syncing ? "Syncing…" : "Sync now"}
          </button>
        </div>
        <div className="mt-4">
          <ErrorMsg msg={err} />
          {!rows && !err && <p className="text-muted-foreground">Loading…</p>}
          {rows && rows.length === 0 && <p className="text-muted-foreground">No sync activity yet.</p>}
          {rows && rows.length > 0 && (
            <ul className="divide-y divide-border">
              {rows.map((r, i) => (
                <li key={r.id ?? i} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                  <span className="font-medium">{EVENTS[r.event ?? ""] ?? r.event ?? "—"}</span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${CHIP[r.status ?? ""] ?? CHIP["pending"]}`}>
                    {r.status ?? "—"}
                  </span>
                  <span className="ml-auto text-sm text-muted-foreground">{fmtDateTime(r.at)}</span>
                  {r.note && <p className="w-full text-sm text-muted-foreground">{r.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </AppShell>
  );
}
