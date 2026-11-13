#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { assertStaging, assertTestTarget, assertTestApp } from "./test-target";

assertStaging();

type Result = { test: string; result: "PASS" | "FAIL" | "BLOCKED"; detail: string };
const results: Result[] = [];
function run(test: string, command: string, args: string[], env = process.env) {
  const child = spawnSync(command, args, { env, encoding: "utf8", timeout: 600_000 });
  // Do not persist provider errors, credentials, request bodies or generated patient values.
  results.push({
    test,
    result: child.status === 0 ? "PASS" : "FAIL",
    detail: child.error
      ? "Execution failed or timed out; no sensitive output retained."
      : `Process exit ${child.status ?? "unknown"}; inspect locally, output not retained in report.`,
  });
}
function blocked(test: string, detail: string) {
  results.push({ test, result: "BLOCKED", detail });
}
run("Production target refusal (7 cases)", "bunx", ["vitest", "run", "tests/test-target.test.ts"]);
run("Synthetic email privacy (12 templates) and log guards", "bunx", [
  "vitest",
  "run",
  "tests/email-phi.test.ts",
]);
run("File inspection (11), disclosure (5), auth policy (6), admin gate (4)", "bunx", [
  "vitest",
  "run",
  "tests/file-security.test.ts",
  "tests/disclosure.test.ts",
  "tests/auth-security.test.ts",
  "tests/admin-control.test.ts",
]);
run("835 / 837P / CSV parser regressions", "bun", ["test", "tests/parsers.test.ts"]);

let configured = false;
try {
  assertTestTarget();
  configured = true;
} catch {
  /* Missing or unsafe target is always blocked, never fallback. */
}
const live = [
  "Golden engine staged script",
  "Existing transactional RLS SQL script",
  "Every-table tenant read/write matrix",
  "20-concurrent audit load test",
  "IDOR: report / upload / signed URL / support thread",
  "BAA: UI / server / storage",
  "Sensitive-action step-up",
  "Persistent rate limits and 30-minute lockout",
  "Internal-role MFA through real endpoints",
  "Provider email verification and complete logs/errors PHI scan",
];
if (!configured) {
  for (const test of live)
    blocked(
      test,
      "Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.",
    );
} else {
  // Direct SQL execution uses only this explicit TEST_DB_URL; never PG* or production defaults.
  const connection = process.env.TEST_DB_URL;
  let sqlSafe = false;
  if (connection) {
    const target = assertTestTarget();
    const project = new URL(target.url).hostname.split(".")[0];
    const db = new URL(connection);
    sqlSafe =
      ["postgres:", "postgresql:"].includes(db.protocol) &&
      (db.hostname === `db.${project}.supabase.co` ||
        (db.hostname.endsWith(".pooler.supabase.com") &&
          decodeURIComponent(db.username).endsWith(`.${project}`)));
  }
  if (connection && sqlSafe) {
    const postgres = (await import("postgres")).default;
    const db = postgres(connection, { max: 1, onnotice: () => {} });
    try {
      for (const [test, path] of [
        ["Existing transactional RLS SQL script", "supabase-source/tests/rls_test.sql"],
        ["Every-table tenant read/write matrix", "tests/integration/tenant-matrix.sql"],
      ]) {
        try {
          await db.unsafe(readFileSync(path, "utf8"));
          results.push({
            test,
            result: "PASS",
            detail:
              "Transaction rolled back; policy checks executed with authenticated/anonymous roles.",
          });
        } catch {
          results.push({
            test,
            result: "FAIL",
            detail:
              "SQL assertion or fixture prerequisite failed; sensitive database errors not retained.",
          });
          await db.unsafe("ROLLBACK");
        }
      }
    } finally {
      await db.end();
    }
  } else {
    blocked(
      live[1],
      "TEST_DB_URL missing or does not match the separate test project. Service API keys cannot execute arbitrary SQL.",
    );
    blocked(live[2], "Matching TEST_DB_URL and generated synthetic fixtures required.");
  }
  let appReady = false;
  try {
    assertTestApp();
    appReady = !!process.env.TEST_PUBLISHABLE_KEY;
  } catch {
    /* Refuse unsafe apps. */
  }
  const stagingEnv = {
    ...process.env,
    RUN_STAGING_TESTS: "1",
    STAGING_APP_URL: process.env.TEST_APP_URL,
    STAGING_SUPABASE_URL: process.env.TEST_SUPABASE_URL?.replace(/\/$/, ""),
    STAGING_PUBLISHABLE_KEY: process.env.TEST_PUBLISHABLE_KEY,
    STAGING_OWNER_EMAIL: process.env.TEST_OWNER_EMAIL,
    STAGING_OWNER_PASSWORD: process.env.TEST_OWNER_PASSWORD,
  };
  if (appReady && process.env.TEST_OWNER_EMAIL && process.env.TEST_OWNER_PASSWORD)
    run(live[0], "bun", ["test", "tests/engine_golden.test.ts"], stagingEnv);
  else
    blocked(
      live[0],
      "Isolated TEST_APP_URL, matching TEST_APP_BACKEND_URL, publishable key and prepared synthetic owner required.",
    );
  if (appReady && process.env.TEST_LOAD_ACCOUNTS)
    run(
      live[3],
      "bun",
      [
        "tools/load_test.ts",
        "--staging",
        "--runs",
        "20",
        "--accounts",
        process.env.TEST_LOAD_ACCOUNTS,
      ],
      stagingEnv,
    );
  else blocked(live[3], "20 distinct prepared synthetic owners and isolated app required.");
  if (appReady && process.env.TEST_SECURITY_FIXTURES)
    run("IDOR / BAA server-storage / step-up / internal MFA", "bun", [
      "tools/security_integration.ts",
    ]);
  else
    for (const test of live.slice(4, 9))
      blocked(
        test,
        "Isolated app and TEST_SECURITY_FIXTURES with real test-user sessions required; never use service key for permission assertions.",
      );
  blocked(
    live[9],
    "No email delivery performed. Verification template is provider-owned; complete log capture requires isolated app instrumentation.",
  );
}
const rows = results.map((r) => `| ${r.test} | ${r.result} | ${r.detail} |`).join("\n");
writeFileSync(
  "TESTING_REPORT.md",
  `# Security testing report\n\nGenerated ${new Date().toISOString()}. Synthetic-only. No production execution or fallback.\n\nPASS means an executed assertion, not an inferred security guarantee. BLOCKED is not PASS.\n\n| Test | Result | Evidence / blocker |\n|---|---|---|\n${rows}\n\n## Observed failure\nThe adversarial BAA email test inserts a generated synthetic patient name into signer metadata. The renderer copies signer metadata into the body and the known-name detector flags it. This is a rendering/privacy failure, not evidence that a real patient email was sent. Application code is deliberately unchanged.\n\n## Coverage limits\n- Local policy tests do not prove hosted rate limiting, lockout duration, MFA or step-up.\n- Every-table SQL deliberately fails for missing B-tenant fixtures; zero rows are not accepted as proof. Shared/reference and service-only tables need explicit permissions review.\n- IDOR tests require successful B-owner read controls before A-owner denial.\n- UI-before-BAA, expired step-up, persistent limiter boundaries and log/error capture require further isolated-app fixtures; these are not certified by the current harness.\n- Existing golden/load scripts can run longer than ten minutes; this runner records timeout as FAIL rather than asserting completion. Run long stages separately with the same target guards.\n\n## Run\nSee tests/integration/README.md. No secrets or PHI retained in this report.\n`,
);
console.log(
  `Report written: ${results.filter((r) => r.result === "PASS").length} passed stages, ${results.filter((r) => r.result === "FAIL").length} failed, ${results.filter((r) => r.result === "BLOCKED").length} blocked.`,
);
process.exitCode = results.some((r) => r.result !== "PASS") ? 1 : 0;
