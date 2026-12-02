import { expect, it } from "vitest";
import { appealLetterWarnings, signingProviderNpi, downloadIdentityValid, downloadLetterData, printedProcedure, printedDenialReason, correspondenceValid, practiceLetter, printedDiagnosis, mailingAddressValid, practiceLogoValid } from "@/lib/appeals/correspondence";
import { authorizationTemplate } from "@/lib/appeals/authorization";
import { deadlineSafeLetter, TEMPLATES } from "@/lib/appeals/letters";

const contact = {
  practice_address: "123 Fictional Way\nTestville, NY 10001",
  practice_phone: "212-555-0100",
  payer_address: "456 Example Avenue\nAlbany, NY 12201",
  payer: "Synthetic Medicare",
  letter_date: "2026-11-12",
  member_id: "TEST-MEMBER-001",
  patient_dob: "1980-02-03",
  signer_npi: "1245319599",
};
const data = {
  practice: "Synthetic Practice",
  payer: "Synthetic Medicare",
  cpt: "11102",
  group_npi: "1234567893",
  provider: "Dr Example",
  provider_npi: "2222222222",
  patient_name: "Alex Synthetic",
  patient_account: "TEST-0099",
  claim_number: "TEST-1135",
  dos: "2026-10-01",
  charge: 210.5,
  denied_amount: 180.25,
  icd10: "L82.1",
};

it.each(["03217496541", "0125550100", "2120550100", "212555010", "21255501000", "12125550100", "+44 2125550100", "212-555-0100 x123"])("rejects invalid US correspondence phone %s", practice_phone => {
  expect(correspondenceValid({ ...contact, practice_phone })).toBe(false);
  expect(downloadIdentityValid({ ...contact, practice_phone })).toBe(false);
  expect(() => practiceLetter(TEMPLATES.medical_necessity, data, { ...contact, practice_phone })).toThrow("APPEAL_DOWNLOAD_IDENTITY_REQUIRED");
});
it.each(["2125550100", "212-555-0100", "(212) 555-0100", "+12125550100", "+1 (212) 555-0100"])("accepts ten US digits with optional +1: %s", practice_phone => {
  expect(correspondenceValid({ ...contact, practice_phone })).toBe(true);
  expect(correspondenceValid({ ...contact, practice_phone: `${practice_phone}${" ".repeat(40)}` })).toBe(false);
});

it("prints L700 as L70.0 without changing the source diagnosis", () => {
  expect(printedDiagnosis("L700")).toBe("L70.0");
  expect(printedDiagnosis("L70.0, S52501A")).toBe("L70.0, S52.501A");
  expect(printedDiagnosis("I10")).toBe("I10");
});
it.each(["", "123 Example Way", "Unknown\nAlbany, NY 12201", "Albany, NY 12201", "123 Example Way\nAlbany, NY", "123 Example Way\nAlbany, ZZ 12201"])("blocks missing or incomplete mailing addresses: %s", (address) => {
  expect(mailingAddressValid(address)).toBe(false);
  expect(correspondenceValid({ ...contact, payer_address: address })).toBe(false);
});
it("accepts a complete PO Box address", () => expect(mailingAddressValid("PO Box 123\nAlbany, NY 12201-1234")).toBe(true));
it("omits absent RARC and retains recorded denial date and credentials", () => {
  const letter = practiceLetter(authorizationTemplate("neither"), { ...data, rarc: null, denial_date: "2026-11-01" }, { ...contact, signer_credentials: "MD" });
  expect(letter).not.toContain("RARC");
  expect(letter).toContain("Denial date: 11/01/2026");
  expect(letter).toContain("Example, MD");
});
it("rejects external and oversized logo payloads", () => {
  expect(practiceLogoValid("https://example.invalid/logo.png")).toBe(false);
  expect(practiceLogoValid("data:image/png;base64," + "A".repeat(1400000))).toBe(false);
});

it("accepts explicit correspondence without saving invented fields into the source", () => {
  expect(correspondenceValid(contact)).toBe(true);
  const original = JSON.stringify(data);
  const result = practiceLetter(authorizationTemplate("neither"), data, contact);
  expect(result).toContain("123 Fictional Way");
  expect(result).toContain("456 Example Avenue");
  expect(result).toContain("TEST-1135");
  expect(result).toContain("$210.50");
  expect(result).toContain("$180.25");
  expect(JSON.stringify(data)).toBe(original);
});
it.each([
  { practice_address: "" },
  { payer_address: "" },
  { practice_address: "A".repeat(601) },
  { payer_address: "a\nb\nc\nd\ne\nf\ng" },
  { practice_phone: "short" },
  { practice_phone: "1234567\nmalicious" },
  { payer_address: "{{PATIENT_NAME}}" },
  { letter_date: "2026-02-30" },
  { letter_date: "2026-13-01" },
  { letter_date: "not a date" },
  { payer: "Synthetic\nPayer" },
])("rejects invalid correspondence %j", (invalid) =>
  expect(correspondenceValid({ ...contact, ...invalid })).toBe(false),
);
it("late letter date cannot restore the before-deadline assertion", () => {
  const text = deadlineSafeLetter(authorizationTemplate("obtained"), "2026-11-10", "2026-11-12");
  const result = practiceLetter(
    text,
    { ...data, appeal_deadline: "2026-11-10" },
    { ...contact, letter_date: "2026-11-01" },
  );
  expect(result).not.toContain("submitted before the appeal deadline");
});
it("on-time letters retain the existing deadline assertion", () => {
  const text = deadlineSafeLetter(authorizationTemplate("obtained"), "2026-11-14", "2026-11-12");
  const result = practiceLetter(text, { ...data, appeal_deadline: "2026-11-14" }, contact);
  expect(result).toContain("submitted before the appeal deadline of 11/14/2026");
});
it("refuses unstructured historical prose instead of dropping it silently", () => {
  expect(() => practiceLetter("Legacy unstructured text", data, contact)).toThrow(
    "APPEAL_LETTER_LAYOUT_INVALID",
  );
});

it.each([
  [authorizationTemplate("obtained"), "Authorization record"],
  [authorizationTemplate("urgent"), "Retro-authorization request"],
  [TEMPLATES.medical_necessity, "Chart notes"],
  [TEMPLATES.bundling_modifier, "Supporting documentation"],
  [TEMPLATES.timely_filing, "Clearinghouse acceptance report"],
  [TEMPLATES.missing_info, "Requested information"],
])("names only the explicitly accompanying document: %s", (text, document) => {
  const result = practiceLetter(text, data, contact);
  expect(result.split("Enclosure: ").slice(1)).toEqual([document]);
  expect(result.indexOf("Enclosure:")).toBeGreaterThan(
    result.indexOf("on behalf of Synthetic Practice"),
  );
});

it("omits enclosures when no document is confirmed, even after the deadline", () => {
  const text = deadlineSafeLetter(authorizationTemplate("neither"), "2026-11-10", "2026-11-12");
  const result = practiceLetter(text, data, contact);
  expect(result).not.toContain("Enclosure:");
  expect(result).not.toContain("submitted before the appeal deadline");
});

it("retains a confirmed enclosure on a late letter without restoring deadline wording", () => {
  const text = deadlineSafeLetter(authorizationTemplate("obtained"), "2026-11-10", "2026-11-12");
  const result = practiceLetter(text, data, contact);
  expect(result).toContain("Enclosure: Authorization record");
  expect(result).not.toContain("submitted before the appeal deadline");
});

it("does not infer enclosures from claim or correspondence values", () => {
  const result = practiceLetter(
    authorizationTemplate("neither"),
    {
      ...data,
      patient_name: "The enclosed chart notes",
      practice: "Authorization record accompanies this appeal",
    },
    contact,
  );
  expect(result).not.toContain("Enclosure:");
});

it("projects recorded member ID into the PDF envelope only", () => {
  const source = { ...data, member_id: "SUMMIT-TEST-MEMBER-001" };
  const letter = practiceLetter(TEMPLATES.medical_necessity, source, { ...contact, member_id: "SUMMIT-TEST-MEMBER-001" });
  expect(letter).toContain("Member ID: SUMMIT-TEST-MEMBER-001");
  expect(TEMPLATES.medical_necessity).not.toContain("SUMMIT-TEST-MEMBER-001");
});
it("projects recorded patient birth date into the PDF envelope", () => {
  expect(practiceLetter(TEMPLATES.medical_necessity, { ...data, patient_dob: "1980-02-03" }, contact)).toContain("Patient date of birth: 02/03/1980");
});
it("warns about missing Member ID without substituting the account", () => {
  expect(appealLetterWarnings({ ...data, patient_dob: "1980-02-03" })).toEqual(["Member ID is not on file."]);
  expect(() => practiceLetter(TEMPLATES.medical_necessity, data, { ...contact, member_id: "" })).toThrow("APPEAL_DOWNLOAD_IDENTITY_REQUIRED");
});
it("warns about missing birth date without substituting the service date", () => {
  expect(appealLetterWarnings({ ...data, member_id: "TEST-MEMBER" })).toEqual(["Patient date of birth is not on file."]);
});
it("never uses the group NPI in the signing provider block", () => {
  const source = { ...data, provider_npi: data.group_npi };
  expect(signingProviderNpi(source)).toBeNull();
  expect(appealLetterWarnings(source)).toContain("The signing provider’s individual NPI is not on file; the group NPI will not be used in the signature.");
  expect(() => practiceLetter(TEMPLATES.medical_necessity, source, { ...contact, signer_npi: data.group_npi })).toThrow("APPEAL_DOWNLOAD_IDENTITY_REQUIRED");
  expect(signingProviderNpi(data)).toBe("2222222222");
});
it("warns when the signing provider has no individual NPI", () => {
  expect(signingProviderNpi({ ...data, provider_npi: null })).toBeNull();
  expect(appealLetterWarnings({ ...data, provider_npi: null })).toHaveLength(3);
});
it("formats the recorded procedure as 99205-25, 1 unit", () => {
  expect(printedProcedure({ ...data, cpt: "99205", modifiers: "25", units: 1 })).toBe("99205-25, 1 unit");
  expect(printedProcedure({ ...data, modifiers: "25,59", units: 2 })).toBe("11102-25-59, 2 units");
  expect(printedProcedure(data)).toBe("11102, units not on file");
});
it("explains CARC 50 without changing the recorded denial code", () => {
  expect(printedDenialReason({ ...data, carc: "50" })).toBe("CARC 50 - not deemed medically necessary");
});
it.each(["member_id", "patient_dob", "signer_npi"] as const)("blocks download when %s is empty", key => {
  expect(downloadIdentityValid({ ...contact, [key]: "" })).toBe(false);
});
it("validates birth dates and NPI check digits, not just their shape", () => {
  expect(downloadIdentityValid({ ...contact, patient_dob: "2026-02-30" })).toBe(false);
  expect(downloadIdentityValid({ ...contact, signer_npi: "1245319590" })).toBe(false);
  expect(downloadIdentityValid(contact)).toBe(true);
});
it("uses identity overrides for this copy only without mutating claim data", () => {
  const before = JSON.stringify(data);
  expect(downloadLetterData(data, contact)).toMatchObject({ member_id: "TEST-MEMBER-001", patient_dob: "1980-02-03", provider_npi: "1245319599" });
  expect(JSON.stringify(data)).toBe(before);
});
it.each([null, "", "   "])("accepts download identity without a linked provider name: %j", provider => {
  const source = { ...data, provider, provider_npi: null };
  const before = JSON.stringify(source);
  const download = downloadLetterData(source, contact);
  expect(signingProviderNpi(download)).toBe("1245319599");
  expect(appealLetterWarnings(download)).toEqual([]);
  expect(() => practiceLetter(TEMPLATES.medical_necessity, source, contact)).not.toThrow();
  expect(JSON.stringify(source)).toBe(before);
});
