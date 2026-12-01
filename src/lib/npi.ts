/** NPI check digit: Luhn over "80840" + first 9 digits must match the 10th digit. */
export function validNpi(npi: string): boolean {
  if (!/^\d{10}$/.test(npi)) return false;
  const digits = ("80840" + npi.slice(0, 9)).split("").map(Number);
  let sum = 0;
  for (let i = digits.length - 1, dbl = true; i >= 0; i--, dbl = !dbl) {
    let d = digits[i]!;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return (10 - (sum % 10)) % 10 === Number(npi[9]);
}
export const NPI_ERROR = "Enter a valid 10-digit NPI (digits only; the check digit doesn't match).";

/** 9-digit Tax ID starting with 00 (not a valid IRS prefix; reserved for synthetic Test organizations only). */
export function isTestTaxId(tin: string): boolean {
  const d = (tin || "").replace(/[\s-]/g, "");
  return /^00\d{7}$/.test(d);
}

/** Validate a 9-digit Tax ID; 00 prefix is allowed only in Test organizations (99 is valid for real orgs; Test orgs accept any 9 digits). */
export function isValidTaxId(tin: string, isTestOrg = false): boolean {
  const d = (tin || "").replace(/[\s-]/g, "");
  if (!/^\d{9}$/.test(d)) return false;
  if (isTestTaxId(d)) return isTestOrg;
  return true;
}

/** Validate a 10-digit check-digit-valid NPI or a 9-digit Tax ID (00 prefix Test orgs only). */
export function isValidNpiOrTaxId(raw: string, isTestOrg = false): boolean {
  const d = (raw || "").replace(/[\s-]/g, "");
  if (d.length === 10) return validNpi(d);
  if (d.length === 9) return isValidTaxId(d, isTestOrg);
  return false;
}
