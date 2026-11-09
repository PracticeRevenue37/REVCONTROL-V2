import { describe, expect, it } from "vitest";
import { activeUpload } from "../src/lib/upload-checks";
import { configuredRetentionDays, RETENTION_DAYS } from "../src/lib/retention";
import { productFlagDefaultOn } from "../src/lib/product-operations";
describe("approved financial safeguards", () => {
  it("ignores soft-deleted uploads while keeping active uploads eligible", () => {
    expect(activeUpload({ status: "parsed", deleted_at: "2026-11-09T16:10:00Z" })).toBe(false);
    expect(activeUpload({ status: "deleted" })).toBe(false);
    expect(activeUpload({ status: "soft_deleted" })).toBe(false);
    expect(activeUpload({ status: "parsed", deleted_at: null })).toBe(true);
  });
  it("sets the policy to 90 days without pretending a missing setting is active", () => {
    expect(RETENTION_DAYS).toBe(90);
    expect(configuredRetentionDays(undefined)).toBeNull();
    expect(configuredRetentionDays(180)).toBe(180);
    expect(configuredRetentionDays(90)).toBe(90);
    expect(configuredRetentionDays(90.5)).toBeNull();
  });
  it("keeps archival and canonical recovery off by default", () => {
    expect(productFlagDefaultOn("safe_file_archival")).toBe(false);
    expect(productFlagDefaultOn("canonical_recovery")).toBe(false);
  });
});
