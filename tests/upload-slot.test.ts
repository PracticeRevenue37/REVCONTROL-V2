import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { waitForSlot } from "@/backend/fns/parse-file.server";

const fakeDb = (answers: boolean[]) => {
  const calls: string[] = [];
  const db = {
    rpc: async (fn: string) => {
      calls.push(fn);
      return { data: answers.shift() ?? false, error: null };
    },
  } as unknown as SupabaseClient;
  return { db, calls };
};

describe("Process again / column mapping share the one-at-a-time slot", () => {
  it("waits while another file is being read, then proceeds", async () => {
    const { db, calls } = fakeDb([false, false, true]);
    expect(await waitForSlot(db, "org", "file", 1000, 1)).toBe(true);
    expect(calls).toEqual(["claim_upload_slot", "claim_upload_slot", "claim_upload_slot"]);
  });
  it("gives up (busy) when the slot never frees", async () => {
    const { db } = fakeDb([]);
    expect(await waitForSlot(db, "org", "file", 5, 1)).toBe(false);
  });
  it("database slot refuses while another file of the practice is reading, and is server-only", () => {
    const sql = readFileSync("supabase-source/migrations/0129_upload_single_file_slot.sql", "utf8");
    expect(sql).toContain("id <> p_file AND status IN ('parsing','quarantined')");
    expect(sql).toContain("FOR UPDATE");
    expect(sql).toContain("FROM public, anon, authenticated");
  });
  it("handler waits for the slot before reading a file directly", () => {
    const src = readFileSync("src/backend/fns/parse-file.server.ts", "utf8");
    expect(src.indexOf("waitForSlot(db, visible.org_id, fileId)")).toBeLessThan(
      src.indexOf("await processFile(db, fileId);"),
    );
  });
});
