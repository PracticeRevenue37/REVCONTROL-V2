import { useState } from "react";
import { hasFailedCheck } from "@/lib/product-operations";
import { partialLabel } from "@/lib/run-partial";
import { RotateCw } from "lucide-react";
import { useNavigate } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { errorText, invoke } from "@/lib/api";
import { RUN_STATUS_LABEL, date, dateTime, usd } from "@/lib/format";
import type { AuditRun } from "@/types";
import { Badge, Button, Card, LinkButton, Loadable, PageHeader, Table } from "@/components/ui";

export const runLink = (r: AuditRun) =>
  r.status === "complete"
    ? `/app/audits/${r.id}/report`
    : r.status === "awaiting_notes"
      ? `/app/audits/${r.id}/sample`
      : `/app/audits/${r.id}/status`;

const STALL_MS = 3 * 60 * 1000;
/** Queued with processing never started for a few minutes. */
export const isStalled = (r: AuditRun) =>
  r.tier === 1 &&
  r.status === "queued" &&
  !r.started_at &&
  Date.now() - Date.parse(r.created_at) > STALL_MS;

export default function Audits() {
  const { ctx } = useAuth();
  const nav = useNavigate();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<Record<string, string>>({});
  const runs = useAsync(async () => {
    const { data, error } = await supabase
      .from("audit_runs")
      .select("*")
      .eq("org_id", ctx!.org_id)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data as AuditRun[];
  }, [ctx?.org_id]);

  const failures = useAsync(async () => {
    const ids = (runs.data ?? []).map((r) => r.id);
    if (!ids.length) return [];
    const { data, error } = await supabase
      .from("engine_jobs")
      .select("run_id,engine,status")
      .in("run_id", ids);
    if (error) throw new Error("Check outcomes unavailable.");
    return data ?? [];
  }, [runs.data]);
  const runJobs = (r: AuditRun) => (failures.data ?? []).filter((j) => j.run_id === r.id);
  const partial = (r: AuditRun) => hasFailedCheck(runJobs(r));
  const restart = async (r: AuditRun) => {
    setBusyId(r.id);
    try {
      await invoke("audit-action", { action: "restart", run_id: r.id });
      setMsg((m) => ({ ...m, [r.id]: "Started" }));
      runs.reload(true);
    } catch (e) {
      setMsg((m) => ({ ...m, [r.id]: `Couldn't start: ${errorText(e)}` }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Audits and reports"
        actions={
          ctx?.role === "practice_owner" && (
            <LinkButton to="/app/onboarding?step=run">Run a new audit</LinkButton>
          )
        }
      />
      <div className="mb-4 grid min-w-0 grid-cols-1 items-center gap-4 border-b border-slate-200 pb-4 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
        <span className="min-w-0 text-slate-600">
          Sample data · Harborlight Hearing Center · 23-page RCM &amp; A/R audit
        </span>
        <LinkButton to="/sample-report/hearing" variant="secondary" className="shrink-0 justify-self-start sm:justify-self-end">
          View sample report
        </LinkButton>
      </div>
      <Card className="audits-list-card">
        <Loadable state={runs}>
          {(rows) => (
            <Table
              rows={rows}
              rowKey={(r) => r.id}
              onRowClick={(r) => nav(runLink(r))}
              empty="No audits yet."
              columns={[
                {
                  key: "tier",
                  header: "Tier",
                  render: (r) =>
                    r.tier === 1
                      ? "Tier 1 · revenue"
                      : r.baseline_run_id
                        ? "Tier 2 · 90-day re-audit"
                        : "Tier 2 · documentation",
                },
                {
                  key: "period",
                  header: "Data period",
                  render: (r) => `${date(r.period_start)} – ${date(r.period_end)}`,
                },
                {
                  key: "status",
                  header: "Status",
                  render: (r) => (
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={
                          r.status === "complete" && !partial(r)
                            ? "green"
                            : r.status === "failed" || isStalled(r)
                              ? "amber"
                              : "blue"
                        }
                      >
                        {partial(r)
                          ? (partialLabel(r.status, runJobs(r)) ?? "Partial – a check failed")
                          : isStalled(r)
                            ? "Not started"
                            : (RUN_STATUS_LABEL[r.status] ?? r.status)}
                      </Badge>
                      {isStalled(r) && (
                        <Button
                          variant="secondary"
                          className="!min-h-9 px-3 py-1 text-xs"
                          disabled={busyId === r.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            restart(r);
                          }}
                        >
                          <RotateCw
                            className={`h-3.5 w-3.5 ${busyId === r.id ? "animate-spin" : ""}`}
                          />
                          {busyId === r.id ? "Starting..." : "Start again"}
                        </Button>
                      )}
                      {msg[r.id] && <span className="text-xs text-slate-600">{msg[r.id]}</span>}
                    </div>
                  ),
                },
                {
                  key: "headline",
                  header: "Estimate",
                  className: "text-right",
                  render: (r) =>
                    r.status === "complete" &&
                    !partial(r) &&
                    !failures.error &&
                    !failures.loading ? (
                      <span className="font-semibold text-brand-800">
                        {usd((r.totals as { headline_usd?: number } | null)?.headline_usd)}
                      </span>
                    ) : (
                      "-"
                    ),
                },
                { key: "created_at", header: "Date", render: (r) => dateTime(r.created_at) },
              ]}
            />
          )}
        </Loadable>
      </Card>
    </div>
  );
}
