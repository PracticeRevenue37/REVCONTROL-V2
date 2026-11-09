import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { contentSecurityPolicy } from "../src/lib/security-headers";
import { THEME_PREPAINT_HASH, THEME_PREPAINT_SCRIPT } from "../src/lib/theme-prepaint";
import { scoredIssues, topIssues, type DataQuality } from "../src/lib/data-quality";

const queueSql = readFileSync("drizzle/migrations/0036_audit_queue_timeouts_apply.sql", "utf8");
const clientError = readFileSync("src/routes/api/public/client-error.ts", "utf8");

describe("script policy", () => {
  const csp = contentSecurityPolicy(undefined, "abc123");
  const scriptSrc = csp.split("; ").find((d) => d.startsWith("script-src"))!;
  it("published site has no 'unsafe-inline' for scripts", () =>
    expect(scriptSrc).not.toContain("'unsafe-inline'"));
  it("allows the per-request nonce", () => expect(scriptSrc).toContain("'nonce-abc123'"));
  it("styles may keep unsafe-inline for now", () =>
    expect(csp).toContain("style-src 'self' 'unsafe-inline'"));
  it("theme pre-paint hash matches the script text", () => {
    expect(`sha256-${createHash("sha256").update(THEME_PREPAINT_SCRIPT).digest("base64")}`).toBe(
      THEME_PREPAINT_HASH,
    );
  });
});

describe("client error endpoint limits", () => {
  it("30 reports per minute per IP", () => {
    expect(clientError).toContain("CLIENT_ERROR_PER_MINUTE = 30");
    expect(clientError).toContain("p_window: 60");
  });
  it("refuses bodies over 8 KB", () =>
    expect(clientError).toContain("CLIENT_ERROR_MAX_BYTES = 8 * 1024"));
});

describe("audit queue timeouts", () => {
  it("a timed-out job is retried once (2 tries total); other failures twice", () =>
    expect(queueSql).toContain(
      "j.attempts < (case when p_error = 'ENGINE_TIMEOUT' then 2 else 3 end)",
    ));
  it("cancels database queries older than 5 minutes", () =>
    expect(queueSql).toMatch(
      /query_start < now\(\) - interval '5 minutes'[\s\S]*pg_cancel_backend/,
    ));
  it("the scheduler only calls the worker when a job is waiting", () =>
    expect(queueSql).toMatch(
      /if exists \(select 1 from pgmq\.q_audit_jobs where vt <= now\(\)\) then\s+perform public\.call_app_job/,
    ));
});

describe("data quality score", () => {
  const dq = {
    score: 99,
    total_lines: 10,
    passed_lines: 9,
    blocking: false,
    blocking_reasons: [],
    issues: [
      { code: "payer_unconfirmed", count: 10 },
      { code: "future_dos", count: 1 },
    ],
  } as unknown as DataQuality;
  it("unconfirmed payer names are not a scored issue", () => {
    expect(scoredIssues(dq).map((i) => i.code)).toEqual(["future_dos"]);
    expect(topIssues(dq).map((i) => i.code)).not.toContain("payer_unconfirmed");
  });
});

describe("migration numbering", () => {
  const files = readdirSync("supabase-source/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const nums = files.map((f) => Number(f.slice(0, 4)));
  it("numbers are unique and run 1, 2, 3 ... with no gaps", () =>
    expect(nums).toEqual(nums.map((_, i) => i + 1)));
  it("includes every change applied to the live database", () => {
    const journal = JSON.parse(readFileSync("drizzle/migrations/meta/_journal.json", "utf8"))
      .entries.length;
    expect(files.length).toBeGreaterThanOrEqual(journal);
  });
});
