import { afterEach, describe, expect, it, vi } from "vitest";
import { logRetentionDryRun } from "@/backend/fns/daily-jobs.server";

const fakeDb = (fail: "error" | "throw" | "lookup-error" | "lookup-throw" | null) => {
  const rows: Record<string, unknown>[] = [];
  const bounds: { start: string; end: string }[] = [];
  let failure = fail;
  const db = {
    from: () => {
      let start = "";
      let end = "";
      let pattern = "";
      const query = {
        select: () => query,
        like: (_column: string, value: string) => {
          pattern = value;
          return query;
        },
        gte: (_column: string, value: string) => {
          start = value;
          return query;
        },
        lt: (_column: string, value: string) => {
          end = value;
          return query;
        },
        limit: async () => {
          if (failure === "lookup-throw") throw new Error("private lookup error");
          bounds.push({ start, end });
          expect(pattern).toBe("retention\\_dry\\_run:%");
          return {
            error: failure === "lookup-error" ? { message: "private lookup error" } : null,
            data: rows
              .filter(
                (row) =>
                  String(row.action).startsWith("retention_dry_run:") &&
                  String(row.at) >= start &&
                  String(row.at) < end,
              )
              .slice(0, 1),
          };
        },
        insert: async (row: Record<string, unknown>) => {
          if (failure === "throw") throw new Error("private write error");
          if (failure === "error") return { error: { message: "private write error" } };
          rows.push(row);
          return { error: null };
        },
      };
      return query;
    },
  };
  return {
    db: db as never,
    rows,
    bounds,
    recover: () => {
      failure = null;
    },
  };
};

describe("retention dry-run line", () => {
  afterEach(() => vi.useRealTimers());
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
  it("skips repeated hourly executions in the same UTC day", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-13T00:17:00Z"));
    const { db, rows, bounds } = fakeDb(null);
    expect(await logRetentionDryRun(db, 2)).toBe("ok");
    vi.setSystemTime(new Date("2026-11-13T23:17:00Z"));
    expect(await logRetentionDryRun(db, 5)).toBe("already_logged");
    expect(rows).toHaveLength(1);
    expect(bounds[1]).toEqual({
      start: "2026-11-13T00:00:00.000Z",
      end: "2026-11-14T00:00:00.000Z",
    });
  });
  it("starts a new day at UTC midnight, not Karachi midnight", async () => {
    vi.useFakeTimers();
    const { db, rows } = fakeDb(null);
    vi.setSystemTime(new Date("2026-11-13T23:59:59+05:00"));
    expect(await logRetentionDryRun(db, 2)).toBe("ok");
    vi.setSystemTime(new Date("2026-11-14T00:17:00+05:00"));
    expect(await logRetentionDryRun(db, 3)).toBe("already_logged");
    vi.setSystemTime(new Date("2026-11-14T00:00:00Z"));
    expect(await logRetentionDryRun(db, 4)).toBe("ok");
    expect(rows).toHaveLength(2);
    expect(rows[1].action).toBe('retention_dry_run:{"due":4,"held":4,"purged":0}');
  });
  it.each(["lookup-error", "lookup-throw"] as const)(
    "does not insert if %s prevents checking today",
    async (failure) => {
      const { db, rows } = fakeDb(failure);
      expect(await logRetentionDryRun(db, 0)).toBe("RETENTION_DRY_RUN_LOG_FAILED");
      expect(rows).toHaveLength(0);
    },
  );
  it.each(["error", "throw", "lookup-error", "lookup-throw"] as const)(
    "allows a later attempt after %s",
    async (failure) => {
      const { db, rows, recover } = fakeDb(failure);
      expect(await logRetentionDryRun(db, 2)).toBe("RETENTION_DRY_RUN_LOG_FAILED");
      recover();
      expect(await logRetentionDryRun(db, 2)).toBe("ok");
      expect(await logRetentionDryRun(db, 2)).toBe("already_logged");
      expect(rows).toHaveLength(1);
    },
  );
});
