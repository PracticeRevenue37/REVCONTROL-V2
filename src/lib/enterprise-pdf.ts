import { validatedBrand, type PartnerBrand, type ReportSummary } from "./enterprise";

/** Only the explicitly projected aggregate DTO can enter an external PDF. */
export async function buildEnterprisePdf(
  summary: ReportSummary,
  brand: PartnerBrand | null,
  logo?: Uint8Array,
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create(),
    page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const safe = validatedBrand(brand),
    name = safe?.name ?? "REVCONTROL";
  const color = (hex: string) =>
    rgb(
      parseInt(hex.slice(1, 3), 16) / 255,
      parseInt(hex.slice(3, 5), 16) / 255,
      parseInt(hex.slice(5, 7), 16) / 255,
    );
  const text = (s: string) => s.replace(/[^\x20-\x7e]/g, "").slice(0, 95);
  const ink = color(safe?.primary_color ?? "#111111"),
    accent = color(safe?.accent_color ?? "#F26A21");
  page.drawRectangle({ x: 0, y: 690, width: 612, height: 102, color: ink });
  let nameX = 48;
  if (logo) {
    try {
      const image = await pdf.embedPng(logo),
        dimensions = image.scaleToFit(90, 45);
      page.drawImage(image, { x: 48, y: 725, width: dimensions.width, height: dimensions.height });
      nameX = 150;
    } catch {
      /* invalid logos fall back to the name */
    }
  }
  page.drawText(text(name), {
    x: nameX,
    y: 745,
    size: 18,
    font: bold,
    color: rgb(1, 1, 1),
    maxWidth: 410,
  });
  page.drawText("REVCONTROL by UControl Billing", {
    x: 48,
    y: 709,
    size: 10,
    font,
    color: rgb(1, 1, 1),
  });
  page.drawRectangle({ x: 0, y: 686, width: 612, height: 4, color: accent });
  page.drawText("Published audit summary", { x: 48, y: 645, size: 21, font: bold, color: ink });
  page.drawText(`Version ${summary.version} | Published ${summary.published_at.slice(0, 10)}`, {
    x: 48,
    y: 620,
    size: 10,
    font,
  });
  const money = (n: number | null) =>
    n === null
      ? "Not evaluated"
      : `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const values: [string, string][] = [
    ["Revenue opportunity", money(summary.opportunity)],
    ["Underpayments (audit period)", money(summary.underpayments)],
    ["Recoverable denials", money(summary.recoverable_denials)],
    ["Findings", String(summary.findings)],
  ];
  values.forEach(([label, value], i) => {
    const y = 565 - i * 65;
    page.drawText(label, { x: 48, y, size: 11, font });
    page.drawText(value, { x: 48, y: y - 25, size: 20, font: bold, color: ink });
  });
  page.drawText("Figures come from the published audit. No patient-level records are included.", {
    x: 48,
    y: 100,
    size: 9,
    font,
  });
  page.drawText("Prepared by UControl Billing | REVCONTROL", { x: 48, y: 65, size: 9, font });
  pdf.setTitle(`${text(name)} - Published audit summary`);
  pdf.setProducer("REVCONTROL by UControl Billing");
  return pdf.save();
}
