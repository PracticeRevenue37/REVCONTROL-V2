import { describe, expect, it, vi } from "vitest";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { render } from "../src/backend/fns/send-email.server";
import { disclosureViolation, safeServerLog } from "../src/backend/fns/_shared/disclosure.server";

const dir = mkdtempSync(join(tmpdir(), "synthetic-phi-"));
execFileSync("python3", ["tools/generate_synthetic_data.py", dir], { stdio: "ignore" });
const csv = readFileSync(join(dir, "charge_detail.csv"), "utf8");
const generatedName = csv.match(/Patient, Test \d+/)?.[0];
if (!generatedName) throw new Error("Synthetic generator patient fixture missing.");
const templates = [
  "security_lockout",
  "welcome",
  "baa_signed",
  "upload_problem",
  "report_ready",
  "tier2_report_ready",
  "sample_ready",
  "reminder_upload",
  "reaudit_due",
  "invite",
  "admin_alert",
  "verification",
  "mfa_enabled",
  "mfa_disabled",
  "password_changed",
];
describe("email privacy: adversarial generator-only patient names", () => {
  for (const template of templates)
    it(`${template} excludes patient fields and monetary details`, () => {
      const message = render(
        {
          id: 1,
          to_email: "synthetic@example.test",
          template,
          attempts: 0,
          data: {
            practice: "Synthetic practice",
            signer: generatedName,
            version: "1",
            path: "/app",
            patient_name: generatedName,
            dob: "01/02/1980",
            member_id: "SYNTHETIC123",
            amount: "$123.45",
            title: "Security notice",
            message: "Open your account.",
          },
        },
        "https://example.test",
      );
      expect(disclosureViolation(message.subject + message.html, "email", [generatedName])).toBe(
        false,
      );
      expect(message.html).not.toContain("SYNTHETIC123");
      expect(message.html).not.toContain("01/02/1980");
      expect(message.html).not.toContain("$123.45");
    });
  it("blocks unsafe log input without emitting it", () => {
    const logger = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      safeServerLog(`patient name: ${generatedName}`);
      expect(logger).toHaveBeenCalledWith("UNSAFE_LOG_BLOCKED");
    } finally {
      logger.mockRestore();
    }
  });
  it("detects a known synthetic patient in outgoing log/error text", () =>
    expect(disclosureViolation(`Failure for ${generatedName}`, "log", [generatedName])).toBe(true));
  it("BAA confirmation body ignores all signer metadata and links to the upload center", () => {
    const message = render(
      {
        id: 1,
        to_email: "synthetic@example.test",
        template: "baa_signed",
        attempts: 0,
        data: {
          signer: generatedName,
          signer_title: "SYNTHETIC_TITLE",
          signed_ip: "192.0.2.123",
          signed_at: "SYNTHETIC_TIMESTAMP",
          practice: generatedName,
          version: "SYNTHETIC_VERSION",
          path: "/unsafe?patient=" + generatedName,
        },
      },
      "https://example.test",
    );
    for (const value of [
      generatedName,
      "SYNTHETIC_TITLE",
      "192.0.2.123",
      "SYNTHETIC_TIMESTAMP",
      "SYNTHETIC_VERSION",
      "/unsafe",
    ])
      expect(message.html).not.toContain(value);
    expect(message.html).toContain('href="https://example.test/app/upload"');
    expect(message.text).toContain("https://example.test/app/upload");
  });
});
