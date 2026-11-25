import { validatedBrand, type PartnerBrand, type ReportSummary } from "./enterprise";
import regular from "./fonts/outfit-regular";
import heavy from "./fonts/outfit-bold";

/** Only the explicitly projected aggregate DTO can enter an external PDF. */
export async function buildEnterprisePdf(
  summary: ReportSummary,
  brand: PartnerBrand | null,
  logo?: Uint8Array,
): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const fontkit = (await import("@pdf-lib/fontkit")).default;
  const pdf = await PDFDocument.create(),
    page = pdf.addPage([612, 792]);
  pdf.registerFontkit(fontkit);
  const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const font = await pdf.embedFont(decode(regular), { subset: true, features: { liga: false } }),
    bold = await pdf.embedFont(decode(heavy), { subset: true, features: { liga: false } });
  const safe = validatedBrand(brand),
    name = safe?.name ?? "REVCONTROL";
  const color = (hex: string) =>
    rgb(
      parseInt(hex.slice(1, 3), 16) / 255,
      parseInt(hex.slice(3, 5), 16) / 255,
      parseInt(hex.slice(5, 7), 16) / 255,
    );
  const text = (s: string) => s.replace(/[^\x20-\x7e]/g, "").slice(0, 95);
  const ink = color(safe?.primary_color ?? "#0A0A0A"),
    accent = color(safe?.accent_color ?? "#C4440F"),
    muted = rgb(0.369, 0.345, 0.322),
    border = rgb(0.886, 0.851, 0.808),
    cream = rgb(0.937, 0.898, 0.851);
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
    color: cream,
  });
  page.drawRectangle({ x: 0, y: 687, width: 612, height: 3, color: accent });
  page.drawText("PUBLISHED AUDIT SUMMARY", { x: 48, y: 656, size: 9, font: bold, color: accent });
  page.drawText("Published audit summary", { x: 48, y: 632, size: 21, font: bold, color: ink });
  page.drawText(`Version ${summary.version} | Published ${summary.published_at.slice(0, 10)}`, {
    x: 48,
    y: 610,
    size: 10,
    font,
    color: muted,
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
    const col = i % 2,
      row = Math.floor(i / 2);
    const x = 48 + col * 264,
      y = 510 - row * 94;
    page.drawRectangle({ x, y, width: 252, height: 78, color: rgb(1, 1, 1), borderColor: border, borderWidth: 0.75 });
    page.drawRectangle({ x, y: y + 75, width: 252, height: 3, color: accent });
    page.drawText(value, { x: x + 14, y: y + 38, size: 20, font: bold, color: accent });
    page.drawText(label, { x: x + 14, y: y + 16, size: 10, font, color: muted });
  });
  page.drawLine({ start: { x: 48, y: 116 }, end: { x: 564, y: 116 }, color: border, thickness: 0.5 });
  page.drawText("Figures come from the published audit. No patient-level records are included.", {
    x: 48,
    y: 96,
    size: 9,
    font,
    color: muted,
  });
  page.drawText("Prepared by UControl Billing | REVCONTROL", { x: 48, y: 65, size: 9, font, color: muted });
  pdf.setTitle(`${text(name)} - Published audit summary`);
  pdf.setProducer("REVCONTROL by UControl Billing");
  return pdf.save();
}
