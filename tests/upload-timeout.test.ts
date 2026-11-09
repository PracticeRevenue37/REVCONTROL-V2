import { describe, expect, it } from "vitest";
import { processFile } from "@/backend/fns/parse-file.server";
import type { SupabaseClient } from "@supabase/supabase-js";

describe("expired upload attempt", () => {
  it("stops processing when the database rejects a timed-out attempt", async () => {
    let downloaded = false;
    const db = {
      from: () => ({
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: { id: "test-file", org_id: "test", storage_path: "test/file" },
              error: null,
            }),
          }),
        }),
        update: () => ({ eq: async () => ({ error: { message: "UPLOAD_ATTEMPT_EXPIRED" } }) }),
      }),
      storage: {
        from: () => ({
          download: async () => {
            downloaded = true;
            throw new Error("Unexpected download");
          },
        }),
      },
    } as unknown as SupabaseClient;
    await expect(processFile(db, "test-file")).rejects.toThrow("UPLOAD_ATTEMPT_EXPIRED");
    expect(downloaded).toBe(false);
  });
});
