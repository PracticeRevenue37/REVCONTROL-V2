import { useEffect, useState } from "react";
import { useNavigate, useParams } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { REPORT_TYPE_LABEL, titleCase } from "@/lib/format";
import type { FileRow } from "@/types";
import { Alert, Button, Card, Loadable, PageHeader, Select } from "@/components/ui";

/** Their columns on the left, our fields in a dropdown, 5-row preview, Save mapping (PRD 7 step 4, 12.2). */
export default function ColumnMap() {
  const { fileId } = useParams();
  const nav = useNavigate();
  const file = useAsync(async () => {
    const { data, error } = await supabase
      .from("files")
      .select(
        "id,original_name,detected_type,status,error,row_count,created_at,parent_file_id,size_bytes",
      )
      .eq("id", fileId!)
      .single();
    if (error) throw error;
    return data as FileRow;
  }, [fileId]);
  const [type, setType] = useState("");
  const [map, setMap] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!file.data) return;
    setType(file.data.detected_type ?? "");
    setMap(file.data.error?.auto_map ?? {});
  }, [file.data]);

  const tpl = type ? file.data?.error?.templates?.[type] : undefined;
  const used = new Set(Object.values(map).filter((v) => v && v !== "ignore"));
  const missing = (tpl?.required ?? []).filter((r) => !used.has(r));

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await rpc("save_column_mapping", { p_file_id: fileId, p_mapping: map, p_report_type: type });
      const res = await invoke<{ status: string }>("parse-file", { file_id: fileId });
      if (res.status === "needs_mapping") {
        setErr("Some required columns are still missing.");
        file.reload(true);
      } else nav("/app/upload");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Match your columns" subtitle={file.data?.original_name} />
      <Loadable state={file}>
        {(f) =>
          !f.error?.headers ? (
            <Alert kind="info">This file does not need column mapping.</Alert>
          ) : (
            <div className="space-y-6">
              <Card title="1. What kind of report is this?">
                <Select
                  aria-label="Report type"
                  className="max-w-sm"
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value);
                    setMap({});
                  }}
                  placeholder="Choose the report type"
                  options={Object.entries(f.error.templates ?? {}).map(
                    ([k, t]) => [k, t.label ?? REPORT_TYPE_LABEL[k] ?? k] as [string, string],
                  )}
                />
              </Card>
              {tpl && (
                <Card
                  title="2. Match each column"
                  subtitle="We save this for your PM system, so the next upload maps itself"
                >
                  {missing.length > 0 && (
                    <div className="mb-3">
                      <Alert kind="warning">
                        Still needed: {missing.map(titleCase).join(", ")}
                      </Alert>
                    </div>
                  )}
                  <div className="overflow-x-auto" data-tour="map-fields" role="region" aria-label="Column mapping" tabIndex={0}>
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="bg-slate-50">
                          <th className="th">Your column</th>
                          <th className="th">Our field</th>
                          <th className="th">Preview (first rows)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {f.error.headers!.map((h, i) => (
                          <tr key={i}>
                            <td className="td font-medium">
                              {h || <span className="text-slate-400">(blank)</span>}
                            </td>
                            <td className="td" data-tour={i === 0 ? "map-select" : undefined}>
                              <Select
                                aria-label={`Map column ${i + 1}${h ? `: ${h}` : " (blank)"}`}
                                value={map[h] ?? ""}
                                onChange={(e) => setMap({ ...map, [h]: e.target.value })}
                                placeholder="Ignore this column"
                                options={tpl.fields.map(
                                  (fl) =>
                                    [
                                      fl,
                                      `${titleCase(fl)}${tpl.required.includes(fl) ? " *" : ""}`,
                                    ] as [string, string],
                                )}
                              />
                            </td>
                            <td className="td text-xs text-slate-500">
                              {(f.error!.preview ?? [])
                                .map((r) => r[i])
                                .filter(Boolean)
                                .slice(0, 5)
                                .join(" · ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {err && (
                    <div className="mt-3">
                      <Alert kind="error">{err}</Alert>
                    </div>
                  )}
                  <div className="mt-4 flex gap-2">
                    <Button
                      onClick={save}
                      loading={busy}
                      disabled={missing.length > 0}
                      hint="Match every required column first"
                    >
                      Save mapping and read the file
                    </Button>
                    <Button variant="secondary" onClick={() => nav("/app/upload")}>
                      Back
                    </Button>
                  </div>
                </Card>
              )}
            </div>
          )
        }
      </Loadable>
    </div>
  );
}
