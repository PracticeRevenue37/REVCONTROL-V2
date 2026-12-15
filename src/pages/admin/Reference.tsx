import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText, invoke, safeFileName } from "@/lib/api";
import { useAsync, useInterval } from "@/lib/hooks";
import { dateTime, num } from "@/lib/format";
import { Alert, Badge, Button, Card, Loadable, PageHeader, Table } from "@/components/ui";
import { LocalityImport } from "@/components/contracts/LocalityImport";

type Ds = {
  dataset: string;
  version: string | null;
  row_count: number | null;
  loaded_at: string | null;
  status: string;
  error: string | null;
  source: string | null;
};
const FORMAT: Record<string, string> = {
  leie: "Downloads the official OIG file, or upload an LEIE CSV (official column layout).",
  sam: "Downloaded automatically from SAM.gov once a day (one API call); individuals only.",
  ncci_ptp:
    "CMS practitioner PTP file (TXT tab-delimited or XLSX): Column 1, Column 2, Effective Date, Deletion Date, Modifier, Rationale.",
  ncci_mue:
    "CMS practitioner MUE file: HCPCS/CPT Code, Practitioner Services MUE Values, MUE Adjudication Indicator, MUE Rationale.",
  mpfs: "CSV: year, locality, cpt, modifier, nonfacility rate, facility rate, global days, mult proc indicator.",
  icd10: "CMS ICD-10-CM order file (fixed width), or CSV with code, description, billable.",
  hcpcs: "CSV: HCPC (code), status, add dt, term dt.",
  clfs: "CMS CLFS public use file (CSV/XLSX): YEAR, HCPCS, MOD, EFF_DATE, INDICATOR, RATE, SHORTDESC.",
  vaccines: "CSV/XLSX: code (CPT/HCPCS), short_desc, cvx_code, source, effective.",
  carc_rarc: "CSV: code, code type (CARC/RARC), description, category, preventable.",
  em_benchmarks: "CSV: year, specialty, cpt, share pct (CMS Part B utilization).",
  lcd: "CSV: lcd id, cpt, icd10, covered, effective.",
};

type Due = {
  dataset: string;
  next_due: string | null;
  state: "up_to_date" | "due_soon" | "overdue";
};
const DUE_LABEL = { up_to_date: "Up to date", due_soon: "Due soon", overdue: "Overdue" } as const;
const DUE_TONE = { up_to_date: "green", due_soon: "amber", overdue: "red" } as const;
/** Official download page and a one-line update note per dataset (PRD 14.4). */
export const REF_SOURCES: Record<
  string,
  { url: string; site: string; how: string; schedule: string }
> = {
  ncci_ptp: {
    url: "https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-procedure-procedure-ptp-edits",
    site: "CMS NCCI PTP edits",
    schedule: "Quarterly (Jan, Apr, Jul, Oct)",
    how: "Download the practitioner PTP files for the new quarter and upload each one here.",
  },
  ncci_mue: {
    url: "https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-medically-unlikely-edits",
    site: "CMS NCCI MUE",
    schedule: "Quarterly (Jan, Apr, Jul, Oct)",
    how: "Download the Practitioner Services MUE table for the new quarter and upload it.",
  },
  mpfs: {
    url: "https://www.cms.gov/medicare/payment/fee-schedules/physician",
    site: "CMS Physician Fee Schedule",
    schedule: "Yearly (Jan) plus mid-year (Jul)",
    how: "Download the national payment amount file (PFALL) for the new release, convert to the CSV columns below and upload.",
  },
  carc_rarc: {
    url: "https://x12.org/codes",
    site: "X12 CARC / RARC code lists",
    schedule: "Quarterly (Jan, Apr, Jul, Oct)",
    how: "Export the current CARC and RARC lists from X12, save as the CSV below and upload.",
  },
  em_benchmarks: {
    url: "https://data.cms.gov/summary-statistics-on-use-and-payments/medicare-utilization-for-part-b",
    site: "CMS Part B utilization data",
    schedule: "Yearly (Jan)",
    how: "Download the latest Part B national summary, build specialty E/M shares and upload the CSV.",
  },
  sam: {
    url: "https://sam.gov/data-services/Exclusions/Public%20V2?privacy=Public",
    site: "SAM.gov Exclusions extract",
    schedule: "Daily at 15:30 UTC (automatic)",
    how: "Version is the SAM file name for that day. If the key stops working, admins are emailed and the last list stays in use.",
  },
  leie: {
    url: "https://oig.hhs.gov/exclusions/exclusions_list.asp",
    site: "OIG LEIE",
    schedule: "Monthly (automatic)",
    how: "Loads automatically each month; use Download latest from OIG to refresh now.",
  },
  icd10: {
    url: "https://www.cms.gov/medicare/coding-billing/icd-10-codes",
    site: "CMS ICD-10-CM",
    schedule: "Yearly (Oct)",
    how: "Download the new fiscal-year ICD-10-CM order file and upload it.",
  },
  hcpcs: {
    url: "https://www.cms.gov/medicare/coding-billing/healthcare-common-procedure-system/quarterly-update",
    site: "CMS HCPCS quarterly update",
    schedule: "Quarterly (Jan, Apr, Jul, Oct)",
    how: "Download the quarterly HCPCS file, save as the CSV below and upload.",
  },
  clfs: {
    url: "https://www.cms.gov/medicare/payment/fee-schedules/clinical-laboratory-fee-schedule-clfs/files",
    site: "CMS Clinical Laboratory Fee Schedule (CLFS)",
    schedule: "Quarterly (Jan, Apr, Jul, Oct)",
    how: "Download the quarterly CLFS public use CSV (e.g. PUF_CLFS_CY2026_Q4V1.csv) and upload it.",
  },
  vaccines: {
    url: "https://www.cms.gov/medicare/payment/part-b-drugs/vaccine-pricing",
    site: "CMS Vaccine Pricing & CDC IIS CPT-CVX",
    schedule: "Yearly (Aug/Oct)",
    how: "Upload the combined vaccine CPT code CSV (code, short_desc, cvx_code, source, effective).",
  },
  lcd: {
    url: "https://www.cms.gov/medicare-coverage-database/downloads/downloads.aspx",
    site: "CMS Medicare Coverage Database",
    schedule: "Quarterly",
    how: "Download the current LCD dataset, extract CPT and ICD-10 pairs and upload the CSV.",
  },
};

/** Pinned spreadsheet library; must match package.json. Reviewed quarterly by an admin. */
export const SHEETJS_VERSION = "0.20.3";
/** Up to date / Due for a quarterly check: due once a new calendar quarter starts after the last check. */
export function quarterlyDue(
  lastChecked: string | null,
  now = new Date(),
): "up_to_date" | "overdue" {
  if (!lastChecked) return "overdue";
  const d = new Date(lastChecked);
  const q = (x: Date) => x.getUTCFullYear() * 4 + Math.floor(x.getUTCMonth() / 3);
  return q(now) > q(d) ? "overdue" : "up_to_date";
}
const SHEETJS_KEY = "revlens.sheetjs_checked_at";
function SheetJsReminder() {
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => {
    setAt(window.localStorage.getItem(SHEETJS_KEY));
  }, []);
  const state = quarterlyDue(at);
  return (
    <Card className="mt-4" title="Check SheetJS security notices">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Badge tone={state === "up_to_date" ? "green" : "red"}>
          {state === "up_to_date" ? "Up to date" : "Due"}
        </Badge>
        <span>
          Pinned version <strong>{SHEETJS_VERSION}</strong> (spreadsheet uploads). Quarterly (Jan,
          Apr, Jul, Oct).
        </span>
        <a href="https://sheetjs.com" target="_blank" rel="noreferrer">
          Official SheetJS site
        </a>
        <Button
          variant="secondary"
          className="!py-1 text-xs"
          onClick={() => {
            const n = new Date().toISOString();
            window.localStorage.setItem(SHEETJS_KEY, n);
            setAt(n);
          }}
        >
          Mark checked
        </Button>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {at ? `Last checked ${dateTime(at)} on this browser.` : "Not checked yet on this browser."}{" "}
        The automatic scan cannot check this library, so review its notices each quarter.
      </p>
    </Card>
  );
}

const SAM_ERRORS: Record<string, string> = {
  SAM_KEY_REJECTED:
    "SAM.gov rejected the API key — it may have expired. Renew it at SAM.gov and replace it in the project's secrets.",
  SAM_KEY_MISSING: "The SAM.gov API key is not set.",
  SAM_CALL_LIMIT: "Today's SAM.gov call limit was reached; it will retry tomorrow.",
  SAM_FILE_NOT_POSTED: "SAM.gov has not posted a recent file yet.",
  SAM_DOWNLOAD_FAILED: "SAM.gov could not be reached. The previous list stays in use.",
};

const LEIE_ERRORS: Record<string, string> = {
  LEIE_COUNT_OUT_OF_RANGE:
    "The downloaded OIG list differs by more than 5% from the list in use (or no earlier list exists to compare with), so it was not activated.",
  LEIE_INCOMPLETE: "Not every row of the OIG file was staged, so it was not activated. Download it again.",
  LEIE_ROW_INVALID_ERROR_HTTP_NA:
    "The OIG file has a row without a last name or exclusion date, so it was not activated.",
};

/** Last refresh date and version per dataset, Run refresh, error log (PRD 12.3, 14.4). */
export default function Reference() {
  const ds = useAsync(async () => {
    const { data, error } = await supabase.from("ref_datasets").select("*").order("dataset");
    if (error) throw error;
    const due = await supabase.rpc("ref_due_status");
    const map = new Map(((due.data ?? []) as Due[]).map((d) => [d.dataset, d]));
    return (data as Ds[]).map((d) => ({ ...d, due: map.get(d.dataset) }));
  }, []);
  const [msg, setMsg] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useInterval(
    () => ds.reload(true),
    3000,
    (ds.data ?? []).some((d) => d.status === "running"),
  );
  const refresh = async (dataset: string, file?: File) => {
    setBusy(dataset);
    setMsg(null);
    try {
      let path: string | undefined;
      if (file) {
        path = `${dataset}/${Date.now()}-${safeFileName(file.name)}`;
        const up = await supabase.storage.from("reference").upload(path, file);
        if (up.error) throw new Error(errorText(up.error));
      }
      await invoke("refresh-reference", { dataset, path });
      setMsg({
        kind: "info",
        text: `${dataset} refresh started. The previous version stays in use if the load fails.`,
      });
      ds.reload(true);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div>
      <PageHeader
        title="Reference data"
        subtitle="Engines record which dataset version they used on every run"
      />
      {msg && (
        <div className="mb-4">
          <Alert kind={msg.kind}>{msg.text}</Alert>
        </div>
      )}
      <Alert kind="warning" title="Licensing">
        CPT descriptors are licensed by the AMA. Load code lists only; confirm licensing before
        showing descriptors.
      </Alert>
      <Card className="mt-4">
        <Loadable state={ds}>
          {(rows) => (
            <Table
              rows={rows}
              rowKey={(r) => r.dataset}
              columns={[
                {
                  key: "dataset",
                  header: "Dataset",
                  render: (r) => (
                    <>
                      <div className="font-medium">{r.dataset}</div>
                      <div className="text-xs text-slate-500">{r.source}</div>
                    </>
                  ),
                },
                { key: "version", header: "Version", render: (r) => r.version ?? "-" },
                { key: "row_count", header: "Rows", render: (r) => num(r.row_count) },
                { key: "loaded_at", header: "Loaded", render: (r) => dateTime(r.loaded_at) },
                {
                  key: "due",
                  header: "Due",
                  render: (r) => {
                    const d = r.due;
                    const src = REF_SOURCES[r.dataset];
                    return (
                      <>
                        {d ? (
                          <Badge tone={DUE_TONE[d.state]}>{DUE_LABEL[d.state]}</Badge>
                        ) : (
                          <Badge tone="gray">Unknown</Badge>
                        )}
                        {d?.next_due && (
                          <div className="mt-1 text-xs text-slate-500">
                            Next refresh {d.next_due}
                          </div>
                        )}
                        {src && (
                          <div className="mt-1 max-w-xs text-xs text-slate-500">
                            {src.schedule}.{" "}
                            <a href={src.url} target="_blank" rel="noreferrer">
                              {src.site}
                            </a>
                            . {src.how}
                          </div>
                        )}
                      </>
                    );
                  },
                },
                {
                  key: "status",
                  header: "Status",
                  render: (r) => (
                    <>
                      <Badge
                        tone={
                          r.status === "ok"
                            ? "green"
                            : r.status === "failed"
                              ? "red"
                              : r.status === "running"
                                ? "blue"
                                : "gray"
                        }
                      >
                        {r.status}
                      </Badge>
                      {r.version?.includes("SAMPLE") && (
                        <span className="ml-1">
                          <Badge tone="amber">sample data</Badge>
                        </span>
                      )}
                      {r.error && (
                        <div className="mt-1 max-w-xs text-xs text-red-700">
                          {SAM_ERRORS[r.error] ?? LEIE_ERRORS[r.error] ?? r.error}
                        </div>
                      )}
                    </>
                  ),
                },
                {
                  key: "act",
                  header: "Refresh",
                  render: (r) => (
                    <div className="space-y-1">
                      {r.dataset === "leie" && (
                        <Button
                          variant="secondary"
                          className="!py-1 text-xs"
                          loading={busy === r.dataset}
                          onClick={() => refresh("leie")}
                        >
                          Download latest from OIG
                        </Button>
                      )}
                      {r.dataset !== "sam" && (
                        <label className="block cursor-pointer text-xs font-medium text-brand-700">
                          Upload file and load
                          <input
                            type="file"
                            hidden
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) refresh(r.dataset, f);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      )}
                      <div className="max-w-xs text-xs text-slate-400">{FORMAT[r.dataset]}</div>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Loadable>
      </Card>
      <SheetJsReminder />
      <LocalityImport />
    </div>
  );
}
