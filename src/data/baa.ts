import {
  BAA_20261110_DATE,
  BAA_20261110_SECTIONS,
  BAA_20261110_SIGNATURE_ROWS,
  BAA_20261110_TITLE,
  BAA_20261110_VERSION,
} from "@/data/baa/2026-11-10";
import {
  BAA_20261130_DATE,
  BAA_20261130_SECTIONS,
  BAA_20261130_SIGNATURE_ROWS,
  BAA_20261130_TITLE,
  BAA_20261130_VERSION,
} from "@/data/baa/2026-11-30";

/** Historical 2026-09 draft text: kept only so agreements signed on it render unchanged. */
const LEGACY_TITLE = "Business Associate Agreement (version 2026-09)";

const LEGACY_SECTIONS: [string, string][] = [
  [
    "Draft notice",
    "This is a template for review by healthcare counsel before production use. It is shown so the signing flow can be tested with synthetic data.",
  ],
  [
    "1. Parties and purpose",
    'This Business Associate Agreement ("Agreement") is entered into between the practice identified in your account ("Covered Entity") and the audit service provider ("Business Associate"). Business Associate will receive, create, maintain or transmit Protected Health Information ("PHI") only to perform a billing, coding and revenue cycle audit for Covered Entity (the "Services").',
  ],
  [
    "2. Definitions",
    'Terms used but not defined in this Agreement have the meanings given in the HIPAA Privacy, Security, Breach Notification and Enforcement Rules at 45 C.F.R. Parts 160 and 164, as amended by the HITECH Act (together, "HIPAA").',
  ],
  [
    "3. Permitted uses and disclosures",
    "Business Associate may use and disclose PHI only as needed to perform the Services, as required by law, or for its proper management and administration as allowed by 45 C.F.R. 164.504(e)(4). Business Associate will use, disclose and request only the minimum necessary PHI. Business Associate will not sell PHI or use it for marketing.",
  ],
  [
    "4. Safeguards",
    "Business Associate will use administrative, physical and technical safeguards that comply with Subpart C of 45 C.F.R. Part 164, including encryption of PHI in transit and at rest, role-based access limited to personnel who need it, multi-factor authentication for internal staff, and logging of every access to PHI.",
  ],
  [
    "5. Reporting",
    "Business Associate will report to Covered Entity any use or disclosure of PHI not allowed by this Agreement, any Security Incident, and any Breach of Unsecured PHI without unreasonable delay and no later than 30 calendar days after discovery, with the information required by 45 C.F.R. 164.410.",
  ],
  [
    "6. Subcontractors",
    "Business Associate will ensure that any subcontractor that creates, receives, maintains or transmits PHI on its behalf agrees in writing to the same restrictions and conditions, including a business associate agreement where required (for example, hosting and AI processing vendors).",
  ],
  [
    "7. Individual rights",
    "Within 15 business days of a request, Business Associate will make PHI in a Designated Record Set available to Covered Entity for access and amendment, and will provide the information needed for an accounting of disclosures, as required by 45 C.F.R. 164.524, 164.526 and 164.528.",
  ],
  [
    "8. Books and records",
    "Business Associate will make its internal practices, books and records relating to PHI available to the Secretary of Health and Human Services for purposes of determining compliance with HIPAA.",
  ],
  [
    "9. Term and termination",
    "This Agreement starts when signed and continues until the Services end. Covered Entity may terminate this Agreement if Business Associate materially breaches it and does not cure the breach within 30 days of written notice.",
  ],
  [
    "10. Return or destruction of PHI",
    "When this Agreement ends, or on Covered Entity's request, Business Associate will return or destroy all PHI. Raw uploads and chart notes of practices that do not become clients are deleted 90 days after the report is delivered; aggregate report data that does not identify patients may be kept. If return or destruction is not feasible, the protections of this Agreement continue for as long as the PHI is kept.",
  ],
  [
    "11. Miscellaneous",
    "This Agreement is interpreted to permit compliance with HIPAA. Any ambiguity is resolved in favor of a meaning that complies with HIPAA. Signing electronically has the same effect as a handwritten signature; the signer's name, title, IP address, date and agreement version are recorded.",
  ],
];

export type BaaText = {
  title: string;
  date: string | null;
  sections: readonly (readonly [string, string])[];
  signatureRows: readonly (readonly [string, string, string])[] | null;
};

/** Text for the version a practice actually signed; any non-current version keeps the old text. */
export function baaText(version: string): BaaText {
  if (version === BAA_20261130_VERSION) {
    return {
      title: BAA_20261130_TITLE,
      date: BAA_20261130_DATE,
      sections: BAA_20261130_SECTIONS,
      signatureRows: BAA_20261130_SIGNATURE_ROWS,
    };
  }
  return version === BAA_20261110_VERSION
    ? {
        title: BAA_20261110_TITLE,
        date: BAA_20261110_DATE,
        sections: BAA_20261110_SECTIONS,
        signatureRows: BAA_20261110_SIGNATURE_ROWS,
      }
    : { title: LEGACY_TITLE, date: null, sections: LEGACY_SECTIONS, signatureRows: null };
}
