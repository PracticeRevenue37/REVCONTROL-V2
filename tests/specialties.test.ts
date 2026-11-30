import { describe, expect, it } from "vitest";
import { SPECIALTIES, SPECIALTY_LEAK_RATES } from "@/lib/constants";

const REQUIRED_SPECIALTIES = [
  "Cardiology",
  "Orthopedics",
  "Sports Medicine",
  "Gastroenterology (GI)",
  "Dermatology",
  "Mental Health",
  "Behavioral Health",
  "Ambulatory Surgical Centers (ASC)",
  "Pain Management & Spine",
  "Urgent Care",
  "Emergency Medicine",
  "Geriatrics",
  "Internal Medicine",
  "Family Medicine",
  "Pathology",
  "Laboratory",
  "Radiology & Diagnostic Imaging",
  "Oncology & Hematology",
  "Neurology",
  "Anesthesiology",
  "Pediatrics",
  "General Surgery",
  "Neurosurgery & Spine Surgery",
  "Plastic & Reconstructive Surgery",
  "Bariatric Surgery",
  "Otolaryngology (ENT)",
  "Ophthalmology & Eye Surgery",
  "Urology & Urologic Surgery",
  "Podiatry & Foot Surgery",
  "Pulmonology & Respiratory Medicine",
  "Nephrology & Dialysis",
  "Rheumatology",
  "Endocrinology & Metabolism",
  "Allergy & Immunology",
  "Infectious Disease",
  "Diagnostic Radiology & Imaging",
  "Pathology & Clinical Laboratory",
  "Emergency Medicine & Trauma",
  "Hospitalist & Critical Care Medicine",
  "Therapy & Behavioral Health",
  "Psychiatry & Behavioral Health",
  "Clinical Psychology & Counseling",
  "Physical Therapy (PT)",
  "Occupational Therapy (OT)",
  "Speech-Language Pathology (SLP)",
  "Chiropractic Care",
  "Pain Management",
  "Obstetrics & Gynecology (OB/GYN)",
  "Dermatology & Medical Aesthetics",
  "Home Health & Hospice Care",
  "DME (Durable Medical Equipment)",
];

describe("SPECIALTIES", () => {
  it("includes every requested medical billing specialty without duplicates and keeps Other last", () => {
    const lower = SPECIALTIES.map((s) => s.toLowerCase());
    expect(new Set(lower).size).toBe(SPECIALTIES.length);
    expect(SPECIALTIES[SPECIALTIES.length - 1]).toBe("Other");
    for (const req of REQUIRED_SPECIALTIES) {
      expect(lower).toContain(req.toLowerCase());
    }
  });

  it("preserves existing stored specialty keys and leak-rate fallback", () => {
    for (const existing of [
      "Dermatology",
      "Audiology / hearing aids",
      "Family medicine",
      "Internal medicine",
      "Plastic surgery",
    ]) {
      expect(SPECIALTIES).toContain(existing);
    }
    for (const s of SPECIALTIES) {
      const range = SPECIALTY_LEAK_RATES[s] ?? SPECIALTY_LEAK_RATES["Other"];
      expect(range).toBeDefined();
      expect(range![0]).toBeGreaterThan(0);
      expect(range![1]).toBeGreaterThan(range![0]);
    }
  });
});