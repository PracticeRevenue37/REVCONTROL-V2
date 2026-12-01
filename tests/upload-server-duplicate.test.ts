import { describe, expect, it } from "vitest";
import { processFile } from "../src/backend/fns/parse-file.server";
import type { SupabaseClient } from "@supabase/supabase-js";

describe("server identical-content skip", () => {
  it("does not parse or write canonical rows when another upload owns the hash", async () => {
    const writes: Record<string, unknown>[] = [];
    const db = {
      from(table: string) {
        if (table !== "files") throw new Error(`Unexpected canonical write: ${table}`);
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: {
                  id: "new",
                  org_id: "test",
                  original_name: "renamed.csv",
                  storage_path: "test/new",
                  intake_purpose: "audit",
                },
                error: null,
              }),
            }),
          }),
          update: (value: Record<string, unknown>) => {
            writes.push(value);
            return { eq: async () => ({ error: null }) };
          },
        };
      },
      storage: {
        from: () => ({
          download: async () => ({ data: new Blob(["claim,cpt\nTS1001,99213"]), error: null }),
        }),
      },
      rpc: async (name: string, args: Record<string, unknown>) => {
        expect(name).toBe("bind_upload_content");
        expect(args.p_file).toBe("new");
        expect(String(args.p_hash)).toMatch(/^[a-f0-9]{64}$/);
        return { data: "previous", error: null };
      },
    } as unknown as SupabaseClient;
    expect(await processFile(db, "new")).toEqual({ status: "skipped", rows: 0 });
    expect(writes.at(-1)).toEqual({
      status: "failed",
      row_count: 0,
      error: { message: "This file is already uploaded" },
    });
  });
});
