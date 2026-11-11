import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { patientStatus } from "../src/lib/patient-status";

(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: () => undefined }, serve: () => {} };
let withPatientStatus: (c: { facts: unknown; billed_lines: unknown }) => { facts: Record<string, unknown> };
let buildUserMessage: (c: unknown, note: string) => string;
beforeAll(async () => {
  ({ withPatientStatus, buildUserMessage } = await import("../src/backend/fns/chart-review.server") as never);
});
const l = (...c: string[]) => c.map((cpt) => ({ cpt }));

describe("patient status from billed E/M family", () => {
  it("9920x is new", () => expect(patientStatus(l("99203"))).toBe("new"));
  it("9921x is established", () => expect(patientStatus(l("99214"))).toBe("established"));
  it("procedure-only is unknown", () => expect(patientStatus(l("11102", "17003"))).toBe("unknown"));
  it("new wins over established", () => expect(patientStatus(l("99204", "99213"))).toBe("new"));
  it("empty or missing lines are unknown", () => {
    expect(patientStatus([])).toBe("unknown");
    expect(patientStatus(null)).toBe("unknown");
  });
  it("codes outside the ranges are unknown", () => expect(patientStatus(l("99201", "99210"))).toBe("unknown"));
});

describe("live chart review request", () => {
  const ctx = (cpts: string[]) => ({ encounter_id: "syn-1", facts: { specialty: "Dermatology", patient_status: "established" }, billed_lines: l(...cpts) });
  it("overrides the database 'established' with unknown for procedure-only claims", () => {
    const msg = buildUserMessage(withPatientStatus(ctx(["17000", "17003"])), "SYNTHETIC NOTE");
    expect(msg).toContain('"patient_status":"unknown"');
    expect(msg).not.toContain('"patient_status":"established"');
  });
  it("keeps established for 99213", () => {
    expect(buildUserMessage(withPatientStatus(ctx(["99213"])), "SYNTHETIC NOTE")).toContain('"patient_status":"established"');
  });
  it("reviewEncounter sends the overridden facts", () => {
    expect(readFileSync("src/backend/fns/chart-review.server.ts", "utf8")).toContain("buildUserMessage(withPatientStatus(ctx), note)");
  });
});
