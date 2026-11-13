import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/offline-tests.yml", "utf8");
const triggers = workflow.split("permissions:")[0];

it("runs on every push and pull request without branch or path filters", () => {
  expect(triggers).toContain("  push:");
  expect(triggers).toContain("  pull_request:");
  expect(triggers).not.toMatch(/branches:|paths:/);
});

it("runs the full Vitest suite and every existing Bun suite without network access", () => {
  expect(workflow).toContain('sudo unshare --net -- env PATH="$PATH" RUN_STAGING_TESTS=0 bunx --no-install vitest run');
  expect(workflow).not.toContain("--exclude");
  const bunSuites = readdirSync("tests").filter((file) => file.endsWith(".test.ts") && /^import .* from ["']bun:test["'];/m.test(readFileSync(`tests/${file}`, "utf8")));
  expect(bunSuites.length).toBe(3);
  for (const file of bunSuites) expect(workflow).toContain(`tests/${file}`);
  expect(workflow).toContain('sudo unshare --net -- env PATH="$PATH" RUN_STAGING_TESTS=0 bun test');
});

it("checks types in a separate network-disabled job with frozen dependencies", () => {
  expect(workflow).toContain("  typecheck:");
  expect(workflow).toContain('sudo unshare --net -- env PATH="$PATH" bunx --no-install tsgo --noEmit');
  expect(workflow.match(/bun install --frozen-lockfile/g)).toHaveLength(2);
});

it("provides no secrets, persisted credentials, database services or integration steps", () => {
  expect(workflow).not.toMatch(/secrets\.|services:|supabase\/|db push|staging_e2e\.py|ai_regression\.ts/);
  expect(workflow.match(/persist-credentials: false/g)).toHaveLength(2);
  expect(workflow).toContain("  contents: read");
  expect(workflow).not.toMatch(/permissions:[\s\S]*?\bwrite\b/);
});

it("keeps database and staging workflows manual-only", () => {
  for (const file of ["ci.yml", "migrations.yml"]) {
    const text = readFileSync(`.github/workflows/${file}`, "utf8");
    const on = text.match(/^on:\n([\s\S]*?)(?=^\S)/m)?.[1];
    expect(on).toContain("  workflow_dispatch:");
    expect(on).not.toMatch(/^  (push|pull_request|schedule|workflow_run):/m);
  }
});