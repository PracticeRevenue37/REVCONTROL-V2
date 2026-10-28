import type { SupabaseClient } from "@supabase/supabase-js";
import { X12_NAME, type ConnectionRow, type Connector, type RemoteFile } from "./types";

export const DROP_BUCKET = "connector-drop";

/** SFTP drop: a private per-practice folder (<org_id>/inbox/) that an SFTP server writes into. */
export function sftpDrop(db: SupabaseClient, c: ConnectionRow): Connector {
  const prefix = (c.drop_path ?? `${c.org_id}/inbox/`).replace(/\/$/, "");
  return {
    async test() {
      if (!prefix.startsWith(c.org_id)) return { ok: false, status: "error", code: "BAD_DROP_PATH" };
      const { error } = await db.storage.from(DROP_BUCKET).list(prefix, { limit: 1 });
      return error ? { ok: false, status: "error", code: "DROP_UNREACHABLE" } : { ok: true };
    },
    async listNewFiles() {
      const out: RemoteFile[] = [];
      for (let offset = 0; offset < 5000; offset += 500) {
        const { data, error } = await db.storage.from(DROP_BUCKET).list(prefix, { limit: 500, offset, sortBy: { column: "name", order: "asc" } });
        if (error) throw new Error("DROP_LIST_FAILED");
        for (const o of data ?? []) {
          if (!o.id || !X12_NAME.test(o.name)) continue;   // folders and non-X12 names are ignored
          const meta = (o.metadata ?? {}) as { size?: number };
          out.push({ path: `${prefix}/${o.name}`, name: o.name, version: o.updated_at ?? o.id, size: meta.size ?? null });
        }
        if ((data ?? []).length < 500) break;
      }
      return out;
    },
    async fetch(f) {
      const { data, error } = await db.storage.from(DROP_BUCKET).download(f.path);
      if (error || !data) throw new Error("DROP_DOWNLOAD_FAILED");
      return new Uint8Array(await data.arrayBuffer());
    },
  };
}

/** Clearinghouse ERA retrieval. Stays "pending enrollment" until the vendor credentials exist as server secrets. */
export function clearinghouse(c: ConnectionRow): Connector {
  const vendor = (process.env["CLEARINGHOUSE_VENDOR"] ?? "availity").toLowerCase();
  const hasCreds = vendor === "availity" && !!process.env["AVAILITY_CLIENT_ID"] && !!process.env["AVAILITY_CLIENT_SECRET"];
  return {
    async test() {
      if (c.vendor !== vendor) return { ok: false, status: "error", code: "VENDOR_NOT_CONFIGURED" };
      if (!hasCreds) return { ok: false, status: "pending_enrollment", code: "PENDING_ENROLLMENT" };
      // Credentials exist but the ERA retrieval call is not built until enrollment is approved and the API contract is confirmed.
      return { ok: false, status: "pending_enrollment", code: "ERA_API_NOT_ENABLED" };
    },
    async listNewFiles() { throw new Error("PENDING_ENROLLMENT"); },
    async fetch() { throw new Error("PENDING_ENROLLMENT"); },
  };
}

/** SMART on FHIR (athenahealth, ModMed, eClinicalWorks): registration stub until partner approval. */
export function fhirStub(): Connector {
  return {
    async test() { return { ok: false, status: "pending_approval", code: "PENDING_PARTNER_APPROVAL" }; },
    async listNewFiles() { throw new Error("PENDING_PARTNER_APPROVAL"); },
    async fetch() { throw new Error("PENDING_PARTNER_APPROVAL"); },
  };
}

export function connectorFor(db: SupabaseClient, c: ConnectionRow): Connector {
  if (c.type === "sftp") return sftpDrop(db, c);
  if (c.type === "clearinghouse") return clearinghouse(c);
  return fhirStub();
}
