import { describe, expect, it } from "vitest";
import {
  BEFORE_UPLOADING_RULE,
  DRAFT_SYSTEMS,
  EDI_PREFERENCE_RULE,
  EXPORT_RULES,
  PM_EXPORT_PROFILES,
  STANDARD_EXPORT_RULE,
  checklistItemSource,
  draftExportHelp,
  exportKind,
  normalizePmSystem,
  type ExportSource,
} from "../src/data/uploadHelp";
import { PM_SYSTEMS } from "../src/lib/constants";

describe("vendor help follows existing checklist rules", () => {
  it("matches both supported alternatives to each required item", () => {
    expect(exportKind(["835"])).toBe("remittance");
    expect(exportKind(["payment_detail"])).toBe("remittance");
    expect(exportKind(["837P"])).toBe("claims");
    expect(exportKind(["charge_detail"])).toBe("claims");
    expect(exportKind(["ar_aging"])).toBe("ar_aging");
    expect(exportKind(["denial_report"])).toBe("denial_report");
  });
  it("keeps 12-month coverage with a 6-month minimum for payments and claims", () => {
    for (const kind of ["remittance", "claims"] as const) {
      expect(EXPORT_RULES[kind].months).toBe(12);
      expect(EXPORT_RULES[kind].minimumMonths).toBe(6);
    }
  });
  it("keeps A/R as a current snapshot and denials optional", () => {
    expect(EXPORT_RULES.ar_aging.dateBasis).toBe("current snapshot");
    expect(EXPORT_RULES.ar_aging.months).toBeNull();
    expect(EXPORT_RULES.denial_report.required).toBe(false);
    expect(EXPORT_RULES.remittance.required).toBe(true);
    expect(EXPORT_RULES.claims.required).toBe(true);
    expect(EXPORT_RULES.ar_aging.required).toBe(true);
  });
  it("keeps fee schedules and staff rosters optional without adding audit prerequisites", () => {
    expect(EXPORT_RULES.fee_schedule.required).toBe(false);
    expect(EXPORT_RULES.staff_roster.required).toBe(false);
    expect(Object.values(EXPORT_RULES).filter(rule => rule.required)).toHaveLength(3);
  });
  it("covers all requested vendors and only matching reports", () => {
    for (const system of DRAFT_SYSTEMS)
      for (const type of ["835","837P","ar_aging","denial_report"])
        expect(draftExportHelp(system,[type])?.kind).toBe(exportKind([type]));
    expect(draftExportHelp("Other",["835"])).toBeNull();
    expect(draftExportHelp("Nextech",["staff_roster"])).toBeNull();
  });

  it("includes every billing-team system in PM_SYSTEMS and DRAFT_SYSTEMS", () => {
    const billingTeamSystems = [
      "DrChrono",
      "Tebra (Kareo)",
      "AdvancedMD",
      "eClinicalWorks",
      "SimplePractice",
      "TherapyNotes",
      "Valant",
      "Office Ally PracticeMate",
      "athenahealth",
      "NextGen",
      "CollaborateMD",
      "CareTracker",
      "ModMed (EMA / PM)",
    ];
    for (const system of billingTeamSystems) {
      expect(PM_SYSTEMS).toContain(system);
      expect(DRAFT_SYSTEMS).toContain(system);
    }
    expect(PM_SYSTEMS).toContain("Nextech");
    expect(PM_SYSTEMS).toContain("Other");
    expect(normalizePmSystem("Kareo / Tebra")).toBe("Tebra (Kareo)");
    expect(normalizePmSystem("ModMed")).toBe("ModMed (EMA / PM)");
  });

  it("maps every checklist item source and rejections source to the billing-team list", () => {
    const expected: Record<
      string,
      { clearinghouse: string; remittance: ExportSource; claims: ExportSource; ar: ExportSource; denials: ExportSource; rejections: ExportSource }
    > = {
      DrChrono: { clearinghouse: "Change Healthcare / TriZetto (ePS backup; Carisk for workers' comp & auto)", remittance: "Your clearinghouse", claims: "Your clearinghouse", ar: "Your PM system", denials: "Your PM system", rejections: "Your PM system" },
      "Tebra (Kareo)": { clearinghouse: "TriZetto", remittance: "Your clearinghouse", claims: "Your clearinghouse", ar: "Your PM system", denials: "Your PM system", rejections: "Your PM system" },
      AdvancedMD: { clearinghouse: "Waystar (preferred) / Change Healthcare", remittance: "Your clearinghouse", claims: "Your clearinghouse", ar: "Your PM system", denials: "Your PM system", rejections: "Your PM system" },
      eClinicalWorks: { clearinghouse: "Change Healthcare / TriZetto", remittance: "Your clearinghouse", claims: "Your clearinghouse", ar: "Your PM system", denials: "Your PM system", rejections: "Your clearinghouse" },
      SimplePractice: { clearinghouse: "Stedi (built in)", remittance: "Your clearinghouse", claims: "Your PM system", ar: "Your PM system", denials: "Your PM system", rejections: "Your PM system" },
      TherapyNotes: { clearinghouse: "CLAIM.MD (built in)", remittance: "Fill our template", claims: "Fill our template", ar: "Fill our template", denials: "Fill our template", rejections: "Fill our template" },
      Valant: { clearinghouse: "Two integrated clearinghouses", remittance: "Your PM system", claims: "Your PM system", ar: "Your PM system", denials: "Your PM system", rejections: "Your clearinghouse" },
      "Office Ally PracticeMate": { clearinghouse: "Office Ally (built in)", remittance: "Your clearinghouse", claims: "Your clearinghouse", ar: "Your PM system", denials: "Fill our template", rejections: "Fill our template" },
      athenahealth: { clearinghouse: "athenahealth (own)", remittance: "Your clearinghouse", claims: "Your clearinghouse", ar: "Your PM system", denials: "Your PM system", rejections: "Your PM system" },
      NextGen: { clearinghouse: "NextGen EDI / partner", remittance: "Your clearinghouse", claims: "Your clearinghouse", ar: "Your PM system", denials: "Your PM system", rejections: "Your PM system" },
      CollaborateMD: { clearinghouse: "CollaborateMD (built in)", remittance: "Your PM system", claims: "Your PM system", ar: "Your PM system", denials: "Your PM system", rejections: "Your clearinghouse" },
      CareTracker: { clearinghouse: "Secure Connect", remittance: "Your clearinghouse", claims: "Your clearinghouse", ar: "Your PM system", denials: "Your PM system", rejections: "Your PM system" },
      "ModMed (EMA / PM)": { clearinghouse: "TriZetto", remittance: "Your PM system", claims: "Your PM system", ar: "Your PM system", denials: "Your clearinghouse", rejections: "Your clearinghouse" },
    };

    for (const [system, row] of Object.entries(expected)) {
      const profile = PM_EXPORT_PROFILES[system as keyof typeof PM_EXPORT_PROFILES];
      expect(profile.clearinghouse).toBe(row.clearinghouse);
      expect(profile.rejections).toBe(row.rejections);
      expect(checklistItemSource(system, ["835", "payment_detail", "charge_payment"])).toBe(row.remittance);
      expect(checklistItemSource(system, ["837P", "charge_detail", "charge_payment"])).toBe(row.claims);
      expect(checklistItemSource(system, ["ar_aging"])).toBe(row.ar);
      expect(checklistItemSource(system, ["denial_report"])).toBe(row.denials);
      expect(checklistItemSource(system, ["fee_schedule"])).toBe("Fill our template");
      expect(checklistItemSource(system, ["staff_roster"])).toBe("Fill our template");
    }
    expect(checklistItemSource("Other", ["835"])).toBe("Your clearinghouse");
    expect(checklistItemSource("Other", ["ar_aging"])).toBe("Your PM system");
    expect(checklistItemSource("Other", ["fee_schedule"])).toBe("Fill our template");
  });

  it("includes exact eCW report names, required rules, and no invented menu paths", () => {
    const ecwRemit = draftExportHelp("eClinicalWorks", ["835", "payment_detail"])!;
    const ecwClaims = draftExportHelp("eClinicalWorks", ["837P", "charge_detail"])!;
    const ecwAr = draftExportHelp("eClinicalWorks", ["ar_aging"])!;
    const ecwDenials = draftExportHelp("eClinicalWorks", ["denial_report"])!;

    expect(ecwRemit.where.join(" ")).toContain("371.05 Financial Analysis at CPT Level - Detail");
    expect(ecwClaims.where.join(" ")).toContain("371.05 Financial Analysis at CPT Level - Detail (or 371.02 Charges at CPT Level)");
    expect(ecwAr.where.join(" ")).toContain("31.09 Payer Claim Aging");
    expect(ecwDenials.where.join(" ")).toContain("36.22 Claim Level Denials");

    const forbiddenMenuPaths = [
      "Report Library",
      "Claim Status Sorter",
      "PM Financial Reporting",
      "Production Summary",
      "Report Builder",
      "Report Inbox",
      "PM Financial Reports",
    ];

    for (const system of DRAFT_SYSTEMS) {
      for (const types of [["835"], ["837P"], ["ar_aging"], ["denial_report"]]) {
        const article = draftExportHelp(system, types)!;
        const combined = [article.range, article.beforeUploading, ...article.where, ...article.settings].join(" ").toLowerCase();
        expect(combined).toContain(STANDARD_EXPORT_RULE.toLowerCase());
        expect(combined).toContain(BEFORE_UPLOADING_RULE.toLowerCase());
        if (types[0] === "835" || types[0] === "837P") {
          expect(combined).toContain(EDI_PREFERENCE_RULE.toLowerCase());
        }
        for (const bad of forbiddenMenuPaths) {
          expect(combined).not.toContain(bad.toLowerCase());
        }
      }
    }
  });
});