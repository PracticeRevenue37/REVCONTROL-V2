import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FEE_SCHEDULE_UPLOAD_NOTE } from "@/lib/upload-templates";
import { recommendDenialAction } from "@/lib/denial-action";
import {
  CERTIFIED_REVIEWER_LABEL,
  certifiedReviewerText,
  hasFullReviewerCertifications,
} from "@/lib/reviewer-certifications";
import {
  APPEAL_TEMPLATE_CATEGORIES,
  buildAppealSummaryBox,
  fillLetter,
  TEMPLATES,
  verifyLetter,
} from "@/lib/appeals/letters";
import { letterPdf } from "@/backend/fns/appeals.server";
import {
  evaluateAdjustmentFlags,
  filterAdjustments,
  type AdjustmentLogRow,
} from "@/lib/adjustments-log";
import { PRODUCT_FLAGS, productFlagDefaultOn } from "@/lib/product-operations";
import { paymentRowsToRecords } from "@/backend/fns/parse-file.server";
import {
  baaSimpleFirstMissingTarget,
  baaSimpleMissingMessage,
} from "@/lib/baa-signature";
import { parseOptionalNonNegInt } from "@/components/practice/PracticeProfileForm";
import { BAA_20261130_SECTIONS } from "@/data/baa/2026-11-30";
import { PDFDocument } from "pdf-lib";

describe("Part B approved changes (#1-#8)", () => {
  it("#1 exposes the exact fee schedule upload copy", () => {
    expect(FEE_SCHEDULE_UPLOAD_NOTE).toBe(
      "Upload your contracted rates or fee schedule (Excel or CSV). You don't need to upload the full payer contract.",
    );
  });

  it("#2 classifies denied claims into Adjustment required, Corrected claim, or Appeal with a one-line reason", () => {
    const today = "2026-12-01";
    expect(
      recommendDenialAction({ carc: "29", appeal_deadline: "2027-01-15", today }).action,
    ).toBe("Adjustment required");
    expect(
      recommendDenialAction({
        carc: "29",
        appeal_deadline: "2027-01-15",
        has_timely_filing_proof: true,
        today,
      }).action,
    ).toBe("Appeal");
    expect(
      recommendDenialAction({ carc: "50", appeal_deadline: "2026-11-15", today }).action,
    ).toBe("Adjustment required");
    expect(
      recommendDenialAction({ carc: "96", modifiers: "25", appeal_deadline: "2027-01-15", today })
        .action,
    ).toBe("Adjustment required");
    expect(
      recommendDenialAction({ carc: "204", modifiers: "", appeal_deadline: "2027-01-15", today })
        .action,
    ).toBe("Adjustment required");
    expect(
      recommendDenialAction({ carc: "96", modifiers: "GA", appeal_deadline: "2027-01-15", today })
        .action,
    ).toBe("Appeal");
    for (const c of ["4", "11", "16"]) {
      const rec = recommendDenialAction({ carc: c, appeal_deadline: "2027-01-15", today });
      expect(rec.action).toBe("Corrected claim");
      expect(rec.reason.length).toBeGreaterThan(10);
    }
    expect(
      recommendDenialAction({ carc: "50", appeal_deadline: "2027-01-15", today }).action,
    ).toBe("Appeal");
  });

  it("#3 renames Recovery ledger to Claims in the UI", () => {
    const ui = readFileSync("src/components/recovery/RecoveryLedger.tsx", "utf8");
    expect(ui).not.toContain('title="Recovery ledger"');
    expect(ui).toContain('title="Claims"');
  });

  it("#4 shows the Certified RCM Specialist and CPC-certified coder label only when both certifications are set", () => {
    expect(CERTIFIED_REVIEWER_LABEL).toBe(
      "Reviewed by a Certified RCM Specialist and CPC-certified coder",
    );
    expect(hasFullReviewerCertifications({ certified_rcm_specialist: true, cpc_certified_coder: true })).toBe(true);
    expect(certifiedReviewerText({ certified_rcm_specialist: true, cpc_certified_coder: true })).toBe(
      CERTIFIED_REVIEWER_LABEL,
    );
    expect(certifiedReviewerText({ certified_rcm_specialist: true, cpc_certified_coder: false })).toBeNull();
    expect(certifiedReviewerText({ certified_rcm_specialist: false, cpc_certified_coder: true })).toBeNull();
    expect(certifiedReviewerText(null)).toBeNull();
  });

  it("#5 provides 5 denial templates, page-1 summary box, and fits within 1-2 pages in PDF", async () => {
    expect(APPEAL_TEMPLATE_CATEGORIES).toEqual([
      "medical_necessity",
      "timely_filing",
      "authorization",
      "coding",
      "bundling",
    ]);
    const data = {
      practice: "Harborlight Hearing Center",
      group_npi: "1234567893",
      provider: "Dr. Jane Example",
      provider_npi: "1245319599",
      payer: "Aetna",
      claim_number: "CLM-9901",
      dos: "2026-10-15",
      submitted: "2026-10-18",
      cpt: "92557",
      modifiers: "59",
      icd10: "H90.3",
      units: 1,
      charge: 185,
      denied_amount: 185,
      carc: "50",
      rarc: "N115",
      denial_date: "2026-11-01",
      appeal_deadline: "2027-01-30",
      patient_name: "Patient, Test 1",
      patient_account: "ACC-1001",
    };
    for (const cat of APPEAL_TEMPLATE_CATEGORIES) {
      const tpl = TEMPLATES[cat];
      const filled = fillLetter(tpl, data);
      expect(verifyLetter(tpl, filled, data)).toEqual([]);
      const box = buildAppealSummaryBox(cat, data);
      expect(box.claimId).toBe("CLM-9901");
      expect(box.payer).toBe("Aetna");
      expect(box.deniedAmount).toBe("$185.00");
      expect(box.argument.split(/\.\s+/).length).toBeGreaterThanOrEqual(2);
    }
    const summary = buildAppealSummaryBox("coding", data);
    const bytes = await letterPdf("Practice appeal letter", fillLetter(TEMPLATES.coding, data), undefined, summary);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(doc.getPageCount()).toBeLessThanOrEqual(2);
  });

  it("#6 flags adjustments inside window, CO-45 above fee schedule, and missing CARC; defaults flag OFF; parses adjustment_amount", () => {
    expect(PRODUCT_FLAGS).toContain("adjustments_log");
    expect(productFlagDefaultOn("adjustments_log")).toBe(false);

    const errs: { row: number; reason: string }[] = [];
    const recs = paymentRowsToRecords(
      [
        ["CLM-1", "1", "99213", "Aetna", "150.00", "100.00", "80.00", "20.00", "CO", "45", "", "", "", "2026-11-01", "CHK1", "50.00"],
        ["CLM-2", "1", "99214", "Aetna", "200.00", "", "0.00", "0.00", "", "", "", "", "", "2026-11-02", "CHK2", "200.00"],
      ],
      {
        claim_number: 0, line_no: 1, cpt: 2, payer: 3, billed: 4, allowed: 5, paid: 6,
        patient_resp: 7, group_code: 8, carc: 9, pr_carc: 10, rarc: 11, claim_status: 12,
        check_date: 13, check_number: 14, adjustment_amount: 15,
      },
      1,
      errs,
    );
    expect(errs).toEqual([]);
    expect(recs[0]?.adjustment_amount).toBe(50);
    expect(recs[1]?.adjustment_amount).toBe(200);
    expect(recs[1]?.cas_adjustments?.[0]).toEqual({ group: "", carc: "", amount: 200 });

    const base: AdjustmentLogRow = {
      remit_id: "1",
      claim_ref: "••0001",
      dos: "2026-11-01",
      check_date: "2026-11-15",
      posting_date: "2026-11-15",
      payer: "Aetna",
      payer_type: "commercial",
      provider: "Dr. Example",
      cpt: "99213",
      billed: 150,
      allowed: 100,
      paid: 80,
      contracted_allowed: 120,
      group_code: "CO",
      carc: "45",
      adjustment_amount: 50,
      appeal_deadline: "2027-02-01",
      marked_for_reversal: false,
      reversal_note: null,
      reversal_updated_at: null,
    };
    const flags = evaluateAdjustmentFlags(base, "2026-12-01").map((f) => f.code);
    expect(flags).toContain("co45_over_schedule");
    expect(flags).toContain("inside_window");

    const missingCarc = evaluateAdjustmentFlags(
      { ...base, remit_id: "2", group_code: null, carc: null, adjustment_amount: 75 },
      "2026-12-01",
    ).map((f) => f.code);
    expect(missingCarc).toContain("missing_reason_code");

    const oldRow: AdjustmentLogRow = { ...base, remit_id: "3", check_date: "2025-10-01", posting_date: "2025-10-01", dos: "2025-09-01" };
    const filtered = filterAdjustments([base, oldRow], {
      today: "2026-12-01",
      month: "2026-11",
      payer: "Aetna",
      provider: "Dr. Example",
      carc: "45",
      flaggedOnly: true,
    });
    expect(filtered.map((r) => r.remit_id)).toEqual(["1"]);
  });

  it("#7 simplifies BAA signing to first and last name while keeping profile entity/NPI/address read-only", () => {
    expect(
      baaSimpleMissingMessage({
        read: true,
        entity: "Harborlight LLC",
        address: "100 Main St, Austin, TX 78701",
        npiTin: "1234567893",
        firstName: "Jane",
        lastName: "Doe",
        agree: true,
      }),
    ).toBeNull();
    expect(
      baaSimpleFirstMissingTarget({
        read: true,
        entity: "Harborlight LLC",
        address: "100 Main St, Austin, TX 78701",
        npiTin: "1234567893",
        firstName: "Jane",
        lastName: "",
        agree: true,
      }),
    ).toBe("baa-last-name");
  });

  it("#8 validates average patients per month/year and keeps BAA legal text untouched", () => {
    expect(parseOptionalNonNegInt("")).toEqual({ value: null });
    expect(parseOptionalNonNegInt("450")).toEqual({ value: 450 });
    expect(parseOptionalNonNegInt("-5").error).toBeDefined();
    expect(parseOptionalNonNegInt("abc").error).toBeDefined();
    expect(parseOptionalNonNegInt("99999999").error).toBeDefined();
    const allBaaText = BAA_20261130_SECTIONS.map(([, body]) => body).join("\n").toLowerCase();
    expect(allBaaText).not.toContain("patients per month");
    expect(allBaaText).not.toContain("patients per year");
  });
});