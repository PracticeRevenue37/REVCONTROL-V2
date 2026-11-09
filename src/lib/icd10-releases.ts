export const ICD10_RELEASES = {
  "FY2026-October": {
    start: "2025-10-01",
    end: "2026-04-01",
    rows: 98186,
    billable: 74719,
    source: "https://www.cms.gov/files/zip/2026-code-descriptions-tabular-order.zip",
  },
  "FY2026-April": {
    start: "2026-04-01",
    end: "2026-10-01",
    rows: 98186,
    billable: 74719,
    source: "https://www.cms.gov/files/zip/april-1-2026-code-descriptions-tabular-order.zip",
  },
  "FY2027-October": {
    start: "2026-10-01",
    end: null,
    rows: 98403,
    billable: 74879,
    source: "https://www.cms.gov/files/zip/2027-code-descriptions-tabular-order.zip",
  },
} as const;
export type Icd10Release = keyof typeof ICD10_RELEASES;

export function identifyIcd10Release(name: string, version: string | null): Icd10Release {
  const value = `${version ?? ""} ${name}`;
  if (/FY2027|(?:order|codes)_2027/i.test(value)) return "FY2027-October";
  if (/FY2026-April|april.*2026|2026.*april|2026-update/i.test(value)) return "FY2026-April";
  if (/FY2026-October|(?:order|codes)_2026/i.test(value)) return "FY2026-October";
  throw new Error("ICD10_RELEASE_REQUIRED");
}

export function parseIcd10Order(text: string) {
  const seen = new Set<string>();
  return text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      if (!/^\d{5} [A-Z0-9]{3,7}\s+[01] /.test(line)) throw new Error("ICD10_ORDER_INVALID");
      const code = line.slice(6, 13).trim();
      if (seen.has(code)) throw new Error("ICD10_DUPLICATE_CODE");
      seen.add(code);
      const description = line.slice(77).trim() || line.slice(16, 76).trim();
      if (!description) throw new Error("ICD10_DESCRIPTION_MISSING");
      return {
        code,
        description,
        billable: line[14] === "1",
        is_unspecified: /unspecified/i.test(description),
      };
    });
}
