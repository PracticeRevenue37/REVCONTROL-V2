import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

describe("cPanel deployment", () => {
 it("deploys only built runtime files outside public_html and never copies secrets or Git", () => {
  const dir = mkdtempSync(join(tmpdir(), "cpanel-test-"));
  try {
   const bin = join(dir, "bin"); mkdirSync(bin); mkdirSync(join(dir, ".output/server"), { recursive: true });
   writeFileSync(join(bin, "node"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
   writeFileSync(join(bin, "npm"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
   writeFileSync(join(dir, ".output/server/index.mjs"), "synthetic server");
   writeFileSync(join(dir, "package.json"), '{"scripts":{"start":"node .output/server/index.mjs"}}');
   writeFileSync(join(dir, ".npmrc"), "legacy-peer-deps=true");
   writeFileSync(join(dir, ".env"), "synthetic secret"); mkdirSync(join(dir, ".git"));
   execFileSync("bash", [resolve("tools/cpanel-deploy.sh")], { cwd: dir, env: { PATH: `${bin}:/usr/bin:/bin`, HOME: dir } });
   const app = join(dir, "apps/revcontrol");
   expect(readFileSync(join(app, ".output/server/index.mjs"), "utf8")).toBe("synthetic server");
   expect(existsSync(join(app, "package.json"))).toBe(true);
   expect(existsSync(join(app, "tmp/restart.txt"))).toBe(true);
   expect(existsSync(join(app, ".env"))).toBe(false); expect(existsSync(join(app, ".git"))).toBe(false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
 });
 it.each(["bad-folder", "failed-build"])("refuses %s without replacing the current output", mode => {
  const dir = mkdtempSync(join(tmpdir(), "cpanel-refusal-"));
  try {
   const bin = join(dir, "bin"); mkdirSync(bin);
   writeFileSync(join(bin, "node"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
   writeFileSync(join(bin, "npm"), "#!/bin/sh\n[ \"$1\" = run ] && exit 1\nexit 0\n", { mode: 0o755 });
   writeFileSync(join(dir, "package.json"), "{}");
   const app = join(dir, mode === "bad-folder" ? "public_html" : "apps/revcontrol");
   mkdirSync(join(app, ".output"), { recursive: true }); writeFileSync(join(app, ".output/keep"), "current");
   expect(() => execFileSync("bash", [resolve("tools/cpanel-deploy.sh")], { cwd: dir, stdio: "pipe", env: { PATH: `${bin}:/usr/bin:/bin`, HOME: dir, CPANEL_APP_ROOT: app } })).toThrow();
   expect(readFileSync(join(app, ".output/keep"), "utf8")).toBe("current");
   expect(existsSync(join(app, "tmp/restart.txt"))).toBe(false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
 });

});
