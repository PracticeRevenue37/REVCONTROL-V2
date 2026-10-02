import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText, invoke, safeFileName } from "@/lib/api";
import { useAsync, useInterval } from "@/lib/hooks";
import { dateTime, num } from "@/lib/format";
import { Alert, Badge, Button, Card, Loadable, PageHeader, Table } from "@/components/ui";

type Ds = { dataset: string; version: string | null; row_count: number | null; loaded_at: string | null; status: string; error: string | null; source: string | null };
const FORMAT: Record<string, string> = {
  leie: "Downloads the official OIG file, or upload an LEIE CSV (official column layout).",
  ncci_ptp: "CMS practitioner PTP file (TXT tab-delimited or XLSX): Column 1, Column 2, Effective Date, Deletion Date, Modifier, Rationale.",
  ncci_mue: "CMS practitioner MUE file: HCPCS/CPT Code, Practitioner Services MUE Values, MUE Adjudication Indicator, MUE Rationale.",
  mpfs: "CSV: year, locality, cpt, modifier, nonfacility rate, facility rate, global days, mult proc indicator.",
  icd10: "CMS ICD-10-CM order file (fixed width), or CSV with code, description, billable.",
  hcpcs: "CSV: HCPC (code), status, add dt, term dt.", carc_rarc: "CSV: code, code type (CARC/RARC), description, category, preventable.",
  em_benchmarks: "CSV: year, specialty, cpt, share pct (CMS Part B utilization).", lcd: "CSV: lcd id, cpt, icd10, covered, effective.",
};

/** Last refresh date and version per dataset, Run refresh, error log (PRD 12.3, 14.4). */
export default function Reference() {
  const ds = useAsync(async () => {
    const { data, error } = await supabase.from("ref_datasets").select("*").order("dataset");
    if (error) throw error;
    return data as Ds[];
  }, []);
  const [msg, setMsg] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useInterval(() => ds.reload(true), 3000, (ds.data ?? []).some((d) => d.status === "running"));
  const refresh = async (dataset: string, file?: File) => {
    setBusy(dataset); setMsg(null);
    try {
      let path: string | undefined;
      if (file) {
        path = `${dataset}/${Date.now()}-${safeFileName(file.name)}`;
        const up = await supabase.storage.from("reference").upload(path, file);
        if (up.error) throw new Error(errorText(up.error));
      }
      await invoke("refresh-reference", { dataset, path });
      setMsg({ kind: "info", text: `${dataset} refresh started. The previous version stays in use if the load fails.` });
      ds.reload(true);
    } catch (e) { setMsg({ kind: "error", text: errorText(e) }); } finally { setBusy(null); }
  };
  return (
    <div>
      <PageHeader title="Reference data" subtitle="Engines record which dataset version they used on every run" />
      {msg && <div className="mb-4"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
      <Alert kind="warning" title="Licensing">CPT descriptors are licensed by the AMA. Load code lists only; confirm licensing before showing descriptors.</Alert>
      <Card className="mt-4">
        <Loadable state={ds}>{(rows) => (
          <Table rows={rows} rowKey={(r) => r.dataset} columns={[
            { key: "dataset", header: "Dataset", render: (r) => <><div className="font-medium">{r.dataset}</div><div className="text-xs text-slate-500">{r.source}</div></> },
            { key: "version", header: "Version", render: (r) => r.version ?? "-" }, { key: "row_count", header: "Rows", render: (r) => num(r.row_count) },
            { key: "loaded_at", header: "Loaded", render: (r) => dateTime(r.loaded_at) },
            { key: "status", header: "Status", render: (r) => <><Badge tone={r.status === "ok" ? "green" : r.status === "failed" ? "red" : r.status === "running" ? "blue" : "gray"}>{r.status}</Badge>
              {r.version?.includes("SAMPLE") && <span className="ml-1"><Badge tone="amber">sample data</Badge></span>}
              {r.error && <div className="mt-1 max-w-xs text-xs text-red-700">{r.error}</div>}</> },
            { key: "act", header: "Refresh", render: (r) => (
              <div className="space-y-1">
                {r.dataset === "leie" && <Button variant="secondary" className="!py-1 text-xs" loading={busy === r.dataset} onClick={() => refresh("leie")}>Download latest from OIG</Button>}
                <label className="block cursor-pointer text-xs font-medium text-brand-700">Upload file and load
                  <input type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) refresh(r.dataset, f); e.target.value = ""; }} /></label>
                <div className="max-w-xs text-xs text-slate-400">{FORMAT[r.dataset]}</div>
              </div>) }]} />
        )}</Loadable>
      </Card>
    </div>
  );
}
