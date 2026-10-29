/** A file waiting at the source. `version` changes when the same path is replaced. */
export type RemoteFile = { path: string; name: string; version: string; size: number | null };

export type TestResult = { ok: true } | { ok: false; status: "pending_enrollment" | "pending_approval" | "error"; code: string };

/** Every data feed implements this. Fetched bytes always go through the normal parse-file pipeline. */
export interface Connector {
  test(): Promise<TestResult>;
  listNewFiles(since: string | null): Promise<RemoteFile[]>;
  fetch(file: RemoteFile): Promise<Uint8Array>;
}

export type ConnectionRow = {
  intake_purpose?: 'audit' | 'pre_submission';
  id: string; org_id: string; type: "clearinghouse" | "sftp" | "fhir"; vendor: string; status: string;
  last_sync_at: string | null; drop_path: string | null; secret_ref: string | null;
};

/** Accept X12 files only; returns the report type or null. */
export function detectX12(bytes: Uint8Array): "835" | "837P" | null {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 4096)).replace(/\s+/g, "");
  if (!head.startsWith("ISA")) return null;
  if (/ST[*|^~:]835/.test(head)) return "835";
  if (/ST[*|^~:]837/.test(head)) return "837P";
  return null;
}

export const X12_NAME = /\.(835|837|edi|x12|txt)$/i;
