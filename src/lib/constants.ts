export const BAA_VERSION = "2026-11-10";
export const BRAND_NAME = "REVCONTROL";
export const COMPANY_NAME = "UControl Billing";
export const BRAND_TAGLINE = "Revenue Cycle Management";
export const BOOKING_URL = (import.meta.env.VITE_BOOKING_URL as string | undefined) || "";
export const SUPPORT_EMAIL = "support@ucontrolbilling.com";
export const GTM_ID = (import.meta.env.VITE_GTM_ID as string | undefined) || "";

export const SPECIALTIES = [
  "Dermatology",
  "Audiology / hearing aids",
  "Plastic surgery",
  "Family medicine",
  "Internal medicine",
  "Orthopedics",
  "Cardiology",
  "Pediatrics",
  "Allergy & Immunology",
  "Ambulatory Surgical Centers (ASC)",
  "Anesthesiology",
  "Bariatric Surgery",
  "Behavioral Health",
  "Chiropractic Care",
  "Clinical Psychology & Counseling",
  "DME (Durable Medical Equipment)",
  "Emergency Medicine",
  "Endocrinology & Metabolism",
  "Gastroenterology (GI)",
  "General Surgery",
  "Geriatrics",
  "Home Health & Hospice Care",
  "Hospitalist & Critical Care Medicine",
  "Infectious Disease",
  "Laboratory",
  "Mental Health",
  "Nephrology & Dialysis",
  "Neurology",
  "Neurosurgery & Spine Surgery",
  "Obstetrics & Gynecology (OB/GYN)",
  "Occupational Therapy (OT)",
  "Oncology & Hematology",
  "Ophthalmology & Eye Surgery",
  "Otolaryngology (ENT)",
  "Pain Management & Spine",
  "Pathology",
  "Physical Therapy (PT)",
  "Podiatry & Foot Surgery",
  "Psychiatry & Behavioral Health",
  "Pulmonology & Respiratory Medicine",
  "Radiology & Diagnostic Imaging",
  "Rheumatology",
  "Speech-Language Pathology (SLP)",
  "Sports Medicine",
  "Urgent Care",
  "Urology & Urologic Surgery",
  "Other",
];
export const PM_SYSTEMS = [
  "ModMed (EMA / PM)",
  "Nextech",
  "eClinicalWorks",
  "athenahealth",
  "AdvancedMD",
  "Kareo / Tebra",
  "NextGen",
  "Other",
];
export const PROVIDER_COUNTS = ["1", "2", "3", "4", "5", "6-10", "11-20", "20+"];
export const TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
];
/** US states, the District of Columbia and US territories. Value = 2-letter code, label = "AL – Alabama". */
export const US_STATES: [string, string][] = [
  ["AL", "AL – Alabama"],
  ["AK", "AK – Alaska"],
  ["AZ", "AZ – Arizona"],
  ["AR", "AR – Arkansas"],
  ["CA", "CA – California"],
  ["CO", "CO – Colorado"],
  ["CT", "CT – Connecticut"],
  ["DE", "DE – Delaware"],
  ["DC", "DC – District of Columbia"],
  ["FL", "FL – Florida"],
  ["GA", "GA – Georgia"],
  ["HI", "HI – Hawaii"],
  ["ID", "ID – Idaho"],
  ["IL", "IL – Illinois"],
  ["IN", "IN – Indiana"],
  ["IA", "IA – Iowa"],
  ["KS", "KS – Kansas"],
  ["KY", "KY – Kentucky"],
  ["LA", "LA – Louisiana"],
  ["ME", "ME – Maine"],
  ["MD", "MD – Maryland"],
  ["MA", "MA – Massachusetts"],
  ["MI", "MI – Michigan"],
  ["MN", "MN – Minnesota"],
  ["MS", "MS – Mississippi"],
  ["MO", "MO – Missouri"],
  ["MT", "MT – Montana"],
  ["NE", "NE – Nebraska"],
  ["NV", "NV – Nevada"],
  ["NH", "NH – New Hampshire"],
  ["NJ", "NJ – New Jersey"],
  ["NM", "NM – New Mexico"],
  ["NY", "NY – New York"],
  ["NC", "NC – North Carolina"],
  ["ND", "ND – North Dakota"],
  ["OH", "OH – Ohio"],
  ["OK", "OK – Oklahoma"],
  ["OR", "OR – Oregon"],
  ["PA", "PA – Pennsylvania"],
  ["RI", "RI – Rhode Island"],
  ["SC", "SC – South Carolina"],
  ["SD", "SD – South Dakota"],
  ["TN", "TN – Tennessee"],
  ["TX", "TX – Texas"],
  ["UT", "UT – Utah"],
  ["VT", "VT – Vermont"],
  ["VA", "VA – Virginia"],
  ["WA", "WA – Washington"],
  ["WV", "WV – West Virginia"],
  ["WI", "WI – Wisconsin"],
  ["WY", "WY – Wyoming"],
  ["AS", "AS – American Samoa"],
  ["GU", "GU – Guam"],
  ["MP", "MP – Northern Mariana Islands"],
  ["PR", "PR – Puerto Rico"],
  ["VI", "VI – U.S. Virgin Islands"],
];
export const POS_CODES: [string, string][] = [
  ["11", "11 - Office"],
  ["19", "19 - Off-campus outpatient hospital"],
  ["22", "22 - On-campus outpatient hospital"],
  ["24", "24 - Ambulatory surgical center"],
  ["21", "21 - Inpatient hospital"],
  ["02", "02 - Telehealth"],
];

/** Upload types offered in the upload center (PRD 7). */
export const UPLOAD_TYPES = [
  "auto",
  "payment_detail",
  "835",
  "charge_detail",
  "837P",
  "ar_aging",
  "denial_report",
  "fee_schedule",
  "staff_roster",
  "cpt_frequency",
];
export const ACCEPTED_EXT = /\.(csv|txt|tsv|xlsx|xls|zip|835|837|edi|x12|dat)$/i;
export { MAX_UPLOAD_BYTES } from "./file-security";

export const CONTACT_CONSENT_TEXT =
  "I agree to be contacted by phone, text message and email about my audit and related services. Consent is not a condition of purchase.";

/** Illustrative leak-rate range (share of annual billed charges) per specialty, used by the homepage calculator. */
export const SPECIALTY_LEAK_RATES: Record<string, [number, number]> = {
  Dermatology: [0.06, 0.09],
  "Audiology / hearing aids": [0.07, 0.1],
  "Plastic surgery": [0.05, 0.08],
  "Family medicine": [0.05, 0.08],
  "Internal medicine": [0.05, 0.08],
  Orthopedics: [0.06, 0.1],
  Cardiology: [0.06, 0.09],
  Pediatrics: [0.04, 0.07],
  Other: [0.05, 0.09],
};
/** Typical monthly billed charges per provider, used only to flag unrealistic inputs. */
export const MONTHLY_CHARGES_PER_PROVIDER: [number, number] = [20_000, 250_000];
