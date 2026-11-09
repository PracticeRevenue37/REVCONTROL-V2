import { describe, expect, it } from "vitest";
import { toZohoLead } from "@/backend/fns/crm-sync.server";

describe("Zoho lead payload", () => {
  it("never contains dollar amounts even when the audit has them", () => {
    const lead = toZohoLead(
      {
        org_id: "o",
        crm_lead_id: null,
        lead_status: "report_delivered",
        contact: { full_name: "Pat Owner", email: "owner@example.test", phone: null },
        practice: {
          name: "Test Practice",
          specialty: "Audiology",
          provider_count: 2,
          pm_system: null,
        },
        utm: {},
        consent: { contact: true, text: null, at: null, ip: null },
        baa_signed_at: null,
        call_booked_at: null,
        audit: {
          run_id: "r",
          headline_usd: 22755,
          max_denial_rate_pct: 12,
          days_in_ar: 40,
          top_findings: ["Modifier use"],
          report_path: "/portal/report",
        },
        tier2: {
          run_id: "t",
          status: "done",
          accuracy_pct: 91,
          undercode_annual_usd: 5000,
          overcode_projected_usd: 100,
        },
      } as never,
      "report_delivered",
      "https://app.example",
    );
    const text = JSON.stringify(lead);
    expect(text).not.toMatch(/\$/);
    expect(text).not.toContain("22755");
    expect(text).not.toContain("5000");
  });
});
