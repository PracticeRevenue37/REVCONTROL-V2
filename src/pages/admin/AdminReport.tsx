import { useState } from "react";
import { useParams } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import type { ReportPayload } from "@/types";
import {
  Alert,
  Button,
  Field,
  Input,
  Loadable,
  Modal,
  PageHeader,
  Select,
  Textarea,
  Checkbox,
} from "@/components/ui";
import { ReportView } from "@/components/report/ReportView";
import { RcmReport } from "@/components/report-rcm/Report";
import type { RcmAuditReport } from "@/data/demoHearingReport";
import { useRcmPdf } from "@/components/report-rcm/RcmPrintCopy";
import { Printer } from "lucide-react";

type Rep = {
  id: string;
  version: number;
  payload: ReportPayload;
  published_at: string | null;
  unpublished_at: string | null;
  hold_reason: string | null;
};
type FindingRow = {
  id: string;
  title: string;
  detail: string | null;
  severity: string;
  dollar_impact: number;
  engine: string;
  status: string;
};

/** Internal preview of any report version (held ones too) + finding corrections before republishing (PRD 18.2). */
export default function AdminReport() {
  const { runId } = useParams();
  const { ctx } = useAuth();
  const admin = ctx?.role === "admin";
  const rep = useAsync(async () => {
    const { data, error } = await supabase
      .from("reports")
      .select("id,version,payload,published_at,unpublished_at,hold_reason")
      .eq("run_id", runId!)
      .order("version", { ascending: false })
      .limit(1);
    if (error) throw error;
    return (data as Rep[])[0] ?? null;
  }, [runId]);
  const findings = useAsync(async () => {
    if (!admin) return [] as FindingRow[];
    const { data } = await supabase
      .from("findings")
      .select("id,title,detail,severity,dollar_impact,engine,status")
      .eq("run_id", runId!)
      .order("priority_score", { ascending: false });
    return (data ?? []) as FindingRow[];
  }, [runId, admin]);
  const pdf = useRcmPdf(runId, rep.data?.payload?.meta ? rep.data.payload : null);
  const [edit, setEdit] = useState<(FindingRow & { hide?: boolean }) | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    if (!edit) return;
    try {
      await rpc("admin_update_finding", {
        p_finding: edit.id,
        p_title: edit.title,
        p_detail: edit.detail,
        p_severity: edit.severity,
        p_dollar: Number(edit.dollar_impact),
        p_hide: !!edit.hide,
      });
      setEdit(null);
      findings.reload(true);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  return (
    <div>
      {pdf.copy}
      <div className={pdf.printing ? "no-print" : undefined}>
        <PageHeader
          title="Report preview"
          subtitle="Internal view. Corrections take effect when you republish from the organization page."
          actions={
            rep.data?.payload?.meta ? (
              <Button variant="secondary" onClick={pdf.download} loading={pdf.busy}>
                <Printer className="h-4 w-4" />
                Download PDF
              </Button>
            ) : undefined
          }
        />
        <Loadable state={rep}>
          {(r) =>
            !r ? (
              <Alert kind="info">No report built yet.</Alert>
            ) : (
              <div>
                <div className="mb-4">
                  {r.hold_reason && !r.published_at ? (
                    <Alert kind="warning" title="Held">
                      {r.hold_reason}
                    </Alert>
                  ) : r.unpublished_at ? (
                    <Alert kind="warning">This version is unpublished.</Alert>
                  ) : (
                    <Alert kind="success">Version {r.version} is published.</Alert>
                  )}
                </div>
                {admin && (findings.data?.length ?? 0) > 0 && (
                  <details className="mb-6 rounded-md border border-slate-200 bg-white p-4">
                    <summary className="cursor-pointer font-medium">
                      Correct findings ({findings.data!.length})
                    </summary>
                    <ul className="mt-3 divide-y divide-slate-100 text-sm">
                      {findings.data!.map((f) => (
                        <li key={f.id} className="flex items-center justify-between gap-2 py-2">
                          <span
                            className={
                              f.status === "qa_rejected" ? "line-through text-slate-400" : ""
                            }
                          >
                            {f.title}
                          </span>
                          <Button
                            variant="ghost"
                            className="!px-2 !py-1"
                            onClick={() => setEdit(f)}
                          >
                            Edit
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {(r.payload as unknown as Partial<RcmAuditReport>)?.template === "rcm_ar_audit" ? (
                  <RcmReport report={r.payload as unknown as RcmAuditReport} />
                ) : (
                  <ReportView p={r.payload} runId={runId} readOnly />
                )}
              </div>
            )
          }
        </Loadable>
      </div>
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title="Correct finding"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button onClick={save}>Save</Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-3">
            {err && <Alert kind="error">{err}</Alert>}
            <Field label="Title">
              <Input
                value={edit.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </Field>
            <Field label="Detail">
              <Textarea
                rows={3}
                value={edit.detail ?? ""}
                onChange={(e) => setEdit({ ...edit, detail: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Severity">
                <Select
                  value={edit.severity}
                  onChange={(e) => setEdit({ ...edit, severity: e.target.value })}
                  options={["low", "medium", "high", "critical"]}
                />
              </Field>
              <Field label="Dollar impact">
                <Input
                  type="number"
                  step="0.01"
                  value={edit.dollar_impact}
                  onChange={(e) => setEdit({ ...edit, dollar_impact: Number(e.target.value) })}
                />
              </Field>
            </div>
            <Checkbox
              label="Remove this finding from the report"
              checked={!!edit.hide}
              onChange={(e) => setEdit({ ...edit, hide: e.target.checked })}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
