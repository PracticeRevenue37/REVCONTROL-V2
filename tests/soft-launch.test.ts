import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderEmail, EMAIL_TEMPLATES } from "../src/lib/email-templates";

const sql = readFileSync("supabase-source/migrations/0028_soft_launch_uploads.sql", "utf8");

describe("soft launch", () => {
  it("uploads default to closed unless the setting is exactly true", () => {
    expect(sql).toMatch(/= 'true'::jsonb, false\)/);
  });
  it("blocks uploads in register_file and in storage", () => {
    expect(sql).toMatch(/if not public\.uploads_open\(\) then\s+raise exception/);
    expect(sql).toMatch(/has_signed_baa\(\) and public\.uploads_open\(\)/);
  });
  it("admin signup email is link-only, without practice name", () => {
    expect(EMAIL_TEMPLATES).toContain("admin_new_signup");
    const e = renderEmail(
      "admin_new_signup",
      { practice: "Harborlight Hearing Center" },
      "https://x.test",
    );
    expect(e.html).toContain("https://x.test/admin/orgs");
    expect(e.html).not.toContain("Harborlight");
  });
});
