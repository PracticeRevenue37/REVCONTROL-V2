import { expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { letterPdf } from "@/backend/fns/appeals.server";
import { buildAppealSummaryBox, fillLetter, TEMPLATES } from "@/lib/appeals/letters";
const data = { practice: "Synthetic Practice", payer: "Synthetic Payer", cpt: "99213", patient_name: "Synthetic Patient", claim_number: "SYN-0186", dos: "2026-11-01", denied_amount: 100, provider: "Synthetic Provider", carc: "11" };
const box = buildAppealSummaryBox("coding", data);
it("a complete one-page PDF succeeds", async () => {
  const pdf = await PDFDocument.load(await letterPdf("Synthetic", "Synthetic Practice\n\nRe: Synthetic dispute\nA short synthetic statement.\n\nSincerely,\nSynthetic Provider", undefined, box, true));
  expect(pdf.getPageCount()).toBe(1);
});
it("a complete two-page PDF succeeds without truncation", async () => {
  const body = `Synthetic Practice\n\nRe: Synthetic dispute\n${Array.from({ length: 60 }, (_, i) => `Synthetic statement line ${i + 1}`).join("\n")}\n\nSincerely,\nSynthetic Provider`;
  const pdf = await PDFDocument.load(await letterPdf("Synthetic", body, undefined, box, true));
  expect(pdf.getPageCount()).toBe(2);
});
it("a three-page PDF is refused instead of truncated", async () => {
  await expect(letterPdf("Synthetic", `Synthetic Practice\n\nRe: Synthetic dispute\n${"Synthetic statement\n".repeat(160)}`, undefined, box, true)).rejects.toThrow("APPEAL_PDF_TOO_LONG");
});
it("a dispute box too tall for page one is refused", async () => {
  await expect(letterPdf("Synthetic", fillLetter(TEMPLATES.coding, data), undefined, { ...box, argument: "Synthetic statement. ".repeat(300) }, true)).rejects.toThrow("APPEAL_PDF_TOO_LONG");
});
