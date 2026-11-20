import { Alert } from "@/components/ui";
// Counsel-controlled contact remains unchanged during the product/support rename.
const SUPPORT_EMAIL = "support@ucontrolbilling.com";

type Doc = { title: string; sections: [string, string][] };
const PRIVACY: Doc = {
  title: "Privacy Policy",
  sections: [
    [
      "What we collect",
      "Business contact details you give us (name, email, phone, practice information), billing reports and chart notes you upload, and basic usage data on our marketing pages if you accept cookies.",
    ],
    [
      "How we use it",
      "To run your audit, deliver your report, contact you about your audit if you gave consent, and improve the service. We never sell personal information.",
    ],
    [
      "Protected health information",
      "PHI in your uploads is handled under the Business Associate Agreement you sign, only to perform the audit, with encryption, access controls and audit logging.",
    ],
    [
      "Retention and deletion",
      "Raw uploads and chart notes from practices that do not become clients are deleted 90 days after the report is delivered. Aggregate report data may be kept. You can request deletion at any time.",
    ],
    ["Contact", `Questions about privacy: ${SUPPORT_EMAIL}`],
  ],
};
const TERMS: Doc = {
  title: "Terms of Service",
  sections: [
    [
      "The service",
      "A web platform that screens a practice's billing data and produces an audit report with estimated opportunities and risks.",
    ],
    [
      "Free audit",
      "The Tier 1 audit is provided free of charge. Paid services are offered separately and only with your agreement.",
    ],
    [
      "No guarantee of results",
      "Findings are screening results based on the data you provide. Dollar amounts are estimates, not a determination of overpayment, fraud or legal liability. Consult qualified healthcare counsel before acting on potential overpayment findings.",
    ],
    [
      "Acceptable use",
      "Upload only data your practice is allowed to share with a business associate. Do not attempt to access other practices' data or interfere with the service.",
    ],
    [
      "Limitation of liability",
      "To the extent allowed by law, the service is provided as-is and our liability is limited to the amount you paid for the service in the prior 12 months.",
    ],
    ["Contact", `Questions: ${SUPPORT_EMAIL}`],
  ],
};

function LegalPage({ doc }: { doc: Doc }) {
  return (
    <div className="site-page legal-page">
      <p className="site-eyebrow">[ Legal ]</p>
      <Alert kind="warning">Draft — final text pending legal review.</Alert>
      <h1 className="mt-6 text-3xl">{doc.title}</h1>
      {doc.sections.map(([h, t]) => (
        <section key={h} className="mt-6">
          <h2 className="text-lg">{h}</h2>
          <p className="mt-1 text-slate-600">{t}</p>
        </section>
      ))}
    </div>
  );
}
export const Privacy = () => <LegalPage doc={PRIVACY} />;
export const Terms = () => <LegalPage doc={TERMS} />;
