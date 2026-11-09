import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertDropFile, dropPrefix, type ConnectionRow } from "@/backend/fns/connectors/types";
import { sftpDrop } from "@/backend/fns/connectors/sources.server";
import { MAX_UPLOAD_BYTES } from "@/lib/file-security";

const org = "11111111-1111-4111-8111-111111111111";
const connection: ConnectionRow = {
  id: "22222222-2222-4222-8222-222222222222",
  org_id: org,
  type: "sftp",
  vendor: "sftp_drop",
  status: "active",
  last_sync_at: null,
  drop_path: null,
  secret_ref: null,
};
const file = { path: `${org}/inbox/synthetic.835`, name: "synthetic.835", version: "1", size: 20 };

describe("private connector drop safety", () => {
  it("uses the exact practice folder boundary", () => {
    expect(dropPrefix(connection)).toBe(`${org}/inbox`);
    expect(() => dropPrefix({ ...connection, drop_path: `${org}-other/inbox` })).toThrow(
      "BAD_DROP_PATH",
    );
  });
  it("rejects traversal and encoded paths", () => {
    for (const path of [
      `${org}/../other`,
      `${org}/inbox/./other`,
      `${org}//inbox`,
      `${org}/%2e%2e`,
      `${org}/inbox\\other`,
    ])
      expect(() => dropPrefix({ ...connection, drop_path: path })).toThrow("BAD_DROP_PATH");
  });
  it("rejects files outside the exact configured folder", () => {
    expect(() =>
      assertDropFile(`${org}/inbox`, { ...file, path: `${org}/other/synthetic.835` }),
    ).toThrow("BAD_DROP_PATH");
    expect(() => assertDropFile(`${org}/inbox`, { ...file, name: "../synthetic.835" })).toThrow(
      "BAD_DROP_PATH",
    );
    expect(() => assertDropFile(`${org}/inbox`, file)).not.toThrow();
  });
  it("enforces the existing 50 MiB file cap", () => {
    expect(MAX_UPLOAD_BYTES).toBe(50 * 1024 * 1024);
    for (const size of [0, -1, 0.5, MAX_UPLOAD_BYTES + 1])
      expect(() => assertDropFile(`${org}/inbox`, { ...file, size })).toThrow("FILE_SIZE_REJECTED");
    expect(() => assertDropFile(`${org}/inbox`, { ...file, size: MAX_UPLOAD_BYTES })).not.toThrow();
  });
  it("refuses a foreign file before any storage call", async () => {
    const from = vi.fn();
    const db = { storage: { from } } as unknown as SupabaseClient;
    await expect(
      sftpDrop(db, connection).fetch({ ...file, path: "other/inbox/synthetic.835" }),
    ).rejects.toThrow("BAD_DROP_PATH");
    expect(from).not.toHaveBeenCalled();
  });
  it("refuses oversized content before allocating its byte buffer", async () => {
    const arrayBuffer = vi.fn();
    const download = vi
      .fn()
      .mockResolvedValue({ data: { size: MAX_UPLOAD_BYTES + 1, arrayBuffer }, error: null });
    const db = { storage: { from: () => ({ download }) } } as unknown as SupabaseClient;
    await expect(sftpDrop(db, connection).fetch({ ...file, size: null })).rejects.toThrow(
      "FILE_SIZE_REJECTED",
    );
    expect(arrayBuffer).not.toHaveBeenCalled();
  });
});
