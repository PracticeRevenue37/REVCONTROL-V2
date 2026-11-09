import { describe, it, expect } from "vitest";
import { skippedText, SOURCE_LABEL } from "@/lib/connections";
describe("connection sync skips", () => {
  it("shows counts with reasons", () =>
    expect(skippedText({ NOT_X12: 2 })).toBe("2 skipped: not 835/837"));
  it("shows nothing when none skipped", () => expect(skippedText({})).toBeNull());
  it("labels drop-folder files", () => expect(SOURCE_LABEL.sftp).toBe("Received via drop folder"));
});
