import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  role: "practice_owner" as string,
  rpc: vi.fn(),
  rows: [
    {
      id: "payer-mercy",
      name: "MERCY CARE AHCCCS",
      payer_id_edi: "86052",
      financial_class: "Medicaid",
      payer_type: "medicaid",
      standard_name: "Medicaid",
      standard_confirmed: true,
      claims_count: 201,
      total_charges: 44450,
      total_paid: 16797.6,
    },
  ],
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ ctx: { org_id: "org-test", role: mocks.role } }),
}));
vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: mocks.rpc },
}));
vi.mock("@/lib/hooks", () => ({
  useAsync: () => ({
    loading: false,
    error: null,
    data: mocks.rows,
    reload: vi.fn(),
  }),
}));

import { DetectedPayersCard, canEditDetectedPayers } from "@/components/upload/DetectedPayersCard";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.role = "practice_owner";
});

describe("DetectedPayersCard payer type override dropdown", () => {
  it("allows only practice_owner and admin to edit payer types", () => {
    expect(canEditDetectedPayers("practice_owner")).toBe(true);
    expect(canEditDetectedPayers("admin")).toBe(true);
    expect(canEditDetectedPayers("practice_member")).toBe(false);
    expect(canEditDetectedPayers("coder")).toBe(false);
    expect(canEditDetectedPayers("sales")).toBe(false);
    expect(canEditDetectedPayers(null)).toBe(false);
  });

  it("renders a Payer type dropdown for practice_owner and admin, and read-only text for practice_member", () => {
    mocks.role = "practice_owner";
    const ownerHtml = renderToStaticMarkup(<DetectedPayersCard embedded />);
    expect(ownerHtml).toContain("Payer type");
    expect(ownerHtml).toContain('aria-label="Payer type for MERCY CARE AHCCCS"');
    expect(ownerHtml).toContain("Medicaid");

    mocks.role = "admin";
    const adminHtml = renderToStaticMarkup(<DetectedPayersCard embedded />);
    expect(adminHtml).toContain('aria-label="Payer type for MERCY CARE AHCCCS"');

    mocks.role = "practice_member";
    const memberHtml = renderToStaticMarkup(<DetectedPayersCard embedded />);
    expect(memberHtml).toContain("Payer type");
    expect(memberHtml).not.toContain('aria-label="Payer type for MERCY CARE AHCCCS"');
    expect(memberHtml).toContain("Medicaid");
  });
});