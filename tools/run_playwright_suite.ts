#!/usr/bin/env bun
import { assertTestApp } from "./test-target";
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

try {
  assertTestApp();
  if (!process.env.TEST_E2E_FIXTURES || !process.env.TEST_EMAIL_INBOX_DIR)
    throw new Error("Test fixtures/inbox required");
} catch {
  appendFileSync(
    "TESTING_REPORT.md",
    "\n## Playwright journeys and Accessibility Review (axe)\n\n| Check | Desktop 1280px | Mobile 390px | Result detail |\n|---|---|---|---|\n" +
      [
        "Owner signup → actual email verification → onboarding → BAA → synthetic EDI → audit → masked print PDF with step-up → support",
        "Member upload deletion denied in UI and server",
        "Coder accept/edit/reject and Tier 2 release lock",
        "Admin support reply round-trip and security center",
        "Admin exclusion review release block",
        "Sales organizations with no synthetic PHI",
        "Axe main public/practice/admin pages",
      ]
        .map(
          (label) =>
            `| ${label} | BLOCKED | BLOCKED | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |`,
        )
        .join("\n") +
      "\n\nAccessibility severity counts are unmeasured, not zero. No accessibility fixes applied without executed findings.\n",
  );
  console.log(
    "BLOCKED: Isolated test app/project, per-role fixtures and captured verification inbox required. Report updated.",
  );
  process.exit(1);
}
const run = spawnSync("python3", ["tools/playwright_journeys.py"], {
  env: { ...process.env, TEST_TARGET_GUARD_PASSED: "1" },
  stdio: "inherit",
  timeout: 600_000,
});
if (run.error)
  appendFileSync(
    "TESTING_REPORT.md",
    "\nPlaywright execution FAILED or exceeded ten minutes; no completion inferred.\n",
  );
process.exit(run.status ?? 1);
