import { describe, it, expect } from "vitest";
import { US_STATES } from "../src/lib/constants";

const CODES = US_STATES.map(([code]) => code);

describe("US_STATES", () => {
  it("lists every state, DC and the five territories", () => {
    expect(CODES.length).toBe(56);
    expect(new Set(CODES).size).toBe(56);
    for (const code of [
      "AL",
      "AK",
      "AZ",
      "AR",
      "CA",
      "CO",
      "CT",
      "DE",
      "DC",
      "FL",
      "GA",
      "HI",
      "ID",
      "IL",
      "IN",
      "IA",
      "KS",
      "KY",
      "LA",
      "ME",
      "MD",
      "MA",
      "MI",
      "MN",
      "MS",
      "MO",
      "MT",
      "NE",
      "NV",
      "NH",
      "NJ",
      "NM",
      "NY",
      "NC",
      "ND",
      "OH",
      "OK",
      "OR",
      "PA",
      "RI",
      "SC",
      "SD",
      "TN",
      "TX",
      "UT",
      "VT",
      "VA",
      "WA",
      "WV",
      "WI",
      "WY",
      "AS",
      "GU",
      "MP",
      "PR",
      "VI",
    ])
      expect(CODES).toContain(code);
  });
  it("keeps codes as two letters and labels as 'CODE – Name'", () => {
    for (const [code, label] of US_STATES) {
      expect(code).toMatch(/^[A-Z]{2}$/);
      expect(label.startsWith(`${code} – `)).toBe(true);
      expect(label.slice(code.length + 3).length).toBeGreaterThan(2);
    }
  });
  it("stores the code, not the full name, for territories", () => {
    expect(US_STATES).toContainEqual(["PR", "PR – Puerto Rico"]);
    expect(US_STATES).toContainEqual(["VI", "VI – U.S. Virgin Islands"]);
    expect(US_STATES).toContainEqual(["MP", "MP – Northern Mariana Islands"]);
  });
});
