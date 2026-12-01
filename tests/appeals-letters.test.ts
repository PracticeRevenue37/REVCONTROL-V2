import { describe, expect, it } from "vitest";
import {
  checkWording,
  deadlinePassed,
  deadlineSafeLetter,
  fillLetter,
  TEMPLATES,
  verifyLetter,
  type LetterData,
} from "@/lib/appeals/letters";

const data: LetterData = {
  practice: "Sunny Dermatology (TEST)",
  group_npi: "1234567893",
  provider: "Dr Test",
  provider_npi: "1245319599",
  payer: "Test Payer",
  claim_number: "CLM-000123",
  dos: "2026-03-04",
  submitted: "2026-03-06",
  cpt: "11102",
  modifiers: "59",
  icd10: "L82.1",
  units: 1,
  charge: 210.5,
  denied_amount: 180.25,
  carc: "50",
  rarc: "N115",
  denial_date: "2026-04-01",
  appeal_deadline: "2026-09-28",
  patient_name: "Test Patient",
  patient_account: "A99",
};

describe("appeal letters", () => {
  it("treats yesterday as late but today, future and absent deadlines as not late", () => {
    expect(deadlinePassed("2026-11-11", "2026-11-12")).toBe(true);
    expect(deadlinePassed("2026-11-12", "2026-11-12")).toBe(false);
    expect(deadlinePassed("2026-11-13", "2026-11-12")).toBe(false);
    expect(deadlinePassed(null, "2026-11-12")).toBe(false);
  });
  it("removes the late claim from every category without changing amounts or valid evidence", () => {
    for (const template of Object.values(TEMPLATES)) {
      const late = deadlineSafeLetter(template, "2026-11-11", "2026-11-12");
      expect(late).not.toContain("submitted before the appeal deadline");
      expect(late).toMatch(/\n\nSincerely,/);
      const filled = fillLetter(late, data);
      expect(filled).toContain("$180.25");
      expect(filled).toContain("$210.50");
      expect(verifyLetter(late, filled, data)).toEqual([]);
      expect(deadlineSafeLetter(template, "2026-11-12", "2026-11-12")).toBe(template);
    }
  });
  it("also strips the claim in an existing saved letter on later download", () => {
    const saved = TEMPLATES.authorization.replace(
      "This appeal is submitted",
      "Our appeal is submitted",
    );
    const late = deadlineSafeLetter(saved, "2026-11-11", "2026-11-12");
    expect(late).not.toContain("submitted before");
    expect(fillLetter(late, data)).toContain("$180.25");
  });
  it("templates contain no digits outside placeholders (one per category)", () => {
    expect(Object.keys(TEMPLATES)).toHaveLength(7);
    for (const t of Object.values(TEMPLATES))
      expect(/[0-9]/.test(t.replace(/\{\{[A-Z0-9_]+\}\}/g, ""))).toBe(false);
  });
  it("every category fills with the exact amounts, codes, dates and claim number", () => {
    for (const t of Object.values(TEMPLATES)) {
      const out = fillLetter(t, data);
      expect(out).toContain("$180.25");
      expect(out).toContain("$210.50");
      expect(out).toContain("CLM-000123");
      expect(out).toContain("03/04/2026");
      expect(out).toContain("09/28/2026");
      expect(verifyLetter(t, out, data)).toEqual([]);
    }
  });
  it("rejects a letter whose number differs from the data", () => {
    const t = TEMPLATES.medical_necessity;
    const tampered = fillLetter(t, data).replace("$180.25", "$1,800.25");
    expect(verifyLetter(t, tampered, data).length).toBeGreaterThan(0);
  });
  it("rejects AI wording that adds a number or drops a field", () => {
    const t = TEMPLATES.authorization;
    expect(
      checkWording(
        t,
        t.replace("To whom it may concern", "Within 30 days, to whom it may concern"),
      ),
    ).toMatch(/number/);
    expect(checkWording(t, t.replaceAll("{{DENIED_AMOUNT}}", "the amount"))).toMatch(/dropped/);
    expect(checkWording(t, t)).toBeNull();
  });
});
