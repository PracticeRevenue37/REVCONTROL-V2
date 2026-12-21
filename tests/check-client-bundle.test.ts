import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
// @ts-expect-error plain ESM tool script
import { scanForSecretNames, SERVER_SECRET_NAMES } from "../tools/check-client-bundle.mjs";

it("flags server secret names and ignores public VITE names", () => {
  const dir = mkdtempSync(join(tmpdir(), "bundle-"));
  try {
    mkdirSync(join(dir, "assets"));
    writeFileSync(join(dir, "assets", "ok.js"), 'const a="VITE_SUPABASE_URL";');
    expect(scanForSecretNames(dir)).toEqual([]);
    writeFileSync(join(dir, "assets", "bad.js"), 'x=process.env.ANTHROPIC_API_KEY');
    const hits = scanForSecretNames(dir);
    expect(hits).toHaveLength(1);
    expect(hits[0].name).toBe("ANTHROPIC_API_KEY");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
it("covers the core server secrets", () => {
  for (const n of ["SUPABASE_SERVICE_ROLE_KEY", "ANTHROPIC_API_KEY", "PHI_KEY", "SENTRY_DSN"]) expect(SERVER_SECRET_NAMES).toContain(n);
});
