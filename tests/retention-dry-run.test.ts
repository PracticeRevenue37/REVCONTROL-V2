import { describe, expect, it } from "vitest";
import { logRetentionDryRun } from "@/backend/fns/daily-jobs.server";

const fakeDb = (fail: "error" | "throw" | null) => {
  const rows: Record<string, unknown>[] = [];
  const db = {
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        if (fail === "throw") throw new Error("down");
        rows.push(row);
        return { error: fail === "error" ? { message: "x" } : null };
      },
    }),
  };
  return { db: db as never, rows };
};

describe("retention dry-run line", () => {
  it("writes one line with due, held and purged 0, and no organization ids", async () => {
    const { db, rows } = fakeDb(null);
    expect(await logRetentionDryRun(db, 2)).toBe("ok");
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe('retention_dry_run:{"due":2,"held":2,"purged":0}');
    expect(rows[0].entity).toBe("retention");
    expect(rows[0].entity_id).toBeNull();
  });
  it("returns a fixed code instead of throwing when the write fails", async () => {
    expect(await logRetentionDryRun(fakeDb("error").db, 0)).toBe("RETENTION_DRY_RUN_LOG_FAILED");
    expect(await logRetentionDryRun(fakeDb("throw").db, 0)).toBe("RETENTION_DRY_RUN_LOG_FAILED");
  });
});
