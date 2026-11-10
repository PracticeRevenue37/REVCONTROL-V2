import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("making a user inactive", () => {
  it("ends all their sessions immediately, like Reset two-step", () => {
    const src = readFileSync("src/backend/fns/manage-users.server.ts", "utf8");
    const block = src.slice(
      src.indexOf('body.action === "set_member_active"'),
      src.indexOf('body.action === "disable_staff"'),
    );
    const end = block.search(
      /if\s*\(!body\.active\)\s*\{\s*const\s*\{\s*error:\s*endError\s*\}\s*=\s*await\s*db\.rpc\(\s*"mfa_end_all_sessions"/,
    );
    expect(end).toBeGreaterThan(block.indexOf("deactivated_at: body.active ? null"));
    expect(end).toBeLessThan(block.indexOf("return json({ ok: true })"));
    expect(readFileSync("src/backend/fns/mfa.server.ts", "utf8")).toMatch(
      /db\.rpc\(\s*["']mfa_end_all_sessions["']/,
    );
  });
});
