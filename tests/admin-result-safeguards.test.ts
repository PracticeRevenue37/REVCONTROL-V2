import { describe, expect, it } from "vitest";
import { terminalReloadEvents } from "../src/lib/reference-outcomes";
import { isLeieReference } from "../src/lib/reference-upload";

describe("November admin result safeguards", () => {
  it("retains bounded public HTTP diagnostics but masks unknown record contents", () => {
    const rows = ["LEIE_DOWNLOAD_FAILED_ERROR_HTTP_503", "LEIE_DOWNLOAD_FAILED_TYPE_HTTP_NA", "SECRET 503"].map(error_code => ({ status: "failed", started_at: "2026-11-12", finished_at: null, error_code }));
    expect(terminalReloadEvents(rows).map(row => row.code)).toEqual(["LEIE_DOWNLOAD_FAILED_ERROR_HTTP_503", "LEIE_DOWNLOAD_FAILED_TYPE_HTTP_NA", "OPERATION_FAILED"]);
  });
  it("counts a failed reload as failure, not a successful scheduler acknowledgement", () => {
    expect(
      terminalReloadEvents([
        {
          status: "running",
          started_at: "2026-11-10T07:00:00Z",
          finished_at: null,
          error_code: null,
        },
        {
          status: "failed",
          started_at: "2026-11-05T14:28:52Z",
          finished_at: "2026-11-05T14:28:53Z",
          error_code: "LEIE_RELOAD_FAILED",
        },
      ]),
    ).toEqual([{ at: "2026-11-05T14:28:53Z", ok: false, code: "LEIE_RELOAD_FAILED" }]);
  });
  it("rejects LEIE content regardless of a roster mapping or filename", () => {
    expect(isLeieReference([["LASTNAME", "FIRSTNAME", "DOB", "NPI", "EXCLTYPE", "EXCLDATE"]])).toBe(
      true,
    );
  });
  it("accepts ordinary practice rosters containing DOB and NPI", () => {
    expect(isLeieReference([["last_name", "first_name", "dob", "npi", "role"]])).toBe(false);
  });
});
