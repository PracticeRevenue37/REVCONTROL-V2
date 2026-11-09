import { describe, expect, it } from "vitest";
import { looksLikePatientDetails } from "@/lib/phi-hint";

describe("Ask our team patient-details warning", () => {
  it("flags a patient name", () =>
    expect(looksLikePatientDetails("Patient: John Carter was denied")).toBe(true));
  it("flags a date of birth", () => expect(looksLikePatientDetails("DOB 03/14/1961")).toBe(true));
  it("flags a member ID", () =>
    expect(looksLikePatientDetails("Member ID: XJH123456789")).toBe(true));
  it("does not flag an ordinary question", () =>
    expect(looksLikePatientDetails("Why is my denial rate higher this month?")).toBe(false));
});
