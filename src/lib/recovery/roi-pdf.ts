import type { RecoverySummary } from "./types";
import regular from "@/lib/fonts/outfit-regular";
import heavy from "@/lib/fonts/outfit-bold";

const money = (n: unknown) =>
  "$" +
  Number(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const label = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Branded client ROI PDF. Aggregates only: no claim numbers, patient names or other patient details. */
export async function buildRoiPdf(s: RecoverySummary, generatedOn: string): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const fontkit = (await import("@pdf-lib/fontkit")).default;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const decode = (v: string) => Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
  const font = await pdf.embedFont(decode(regular), { subset: true, features: { liga: false } }),
    bold = await pdf.embedFont(decode(heavy), { subset: true, features: { liga: false } });
  const black = rgb(0.039, 0.039, 0.039),
    ink = rgb(0.141, 0.129, 0.122),
    muted = rgb(0.369, 0.345, 0.322),
    orange = rgb(0.769, 0.267, 0.059),
    cream = rgb(0.937, 0.898, 0.851),
    border = rgb(0.886, 0.851, 0.808),
    zebra = rgb(0.969, 0.953, 0.933),
    green = rgb(0.086, 0.424, 0.247),
    white = rgb(1, 1, 1);
  const clean = (t: string) => t.replace(/[–—·]/g, "-").replace(/[^\x20-\x7E]/g, "");
  let page = pdf.addPage([612, 792]);
  let y = 792;
  page.drawRectangle({ x: 0, y: 742, width: 612, height: 50, color: black });
  page.drawText("REVCONTROL", { x: 48, y: 760, size: 16, font: bold, color: white });
  page.drawText("by UControl Billing", {
    x: 48 + bold.widthOfTextAtSize("REVCONTROL", 16) + 10,
    y: 761,
    size: 9,
    font,
    color: cream,
  });
  page.drawRectangle({ x: 0, y: 739, width: 612, height: 3, color: orange });
  y = 716;
  page.drawText("RECOVERY REPORT", { x: 48, y, size: 8.5, font: bold, color: orange });
  y -= 20;
  page.drawText(clean("Recovery report"), { x: 48, y, size: 20, font: bold, color: black });
  y -= 20;
  page.drawText(clean(`${s.practice ?? "Practice"} · generated ${generatedOn}`), {
    x: 48,
    y,
    size: 10,
    font,
    color: muted,
  });
  y -= 34;

  const tiles: [string, string, boolean][] = [
    ["Identified", money(s.identified), false],
    ["Recovered", money(s.recovered), true],
    ["Still open", money(s.open), false],
    ["Recovered of identified", s.recovered_pct == null ? "-" : `${s.recovered_pct}%`, false],
  ];
  tiles.forEach(([t, v, g], i) => {
    const x = 48 + i * 130;
    page.drawRectangle({
      x,
      y: y - 46,
      width: 122,
      height: 58,
      color: white,
      borderColor: border,
      borderWidth: 0.75,
    });
    page.drawRectangle({ x, y: y + 9, width: 122, height: 3, color: g ? green : orange });
    page.drawText(clean(v), { x: x + 9, y: y - 16, size: 14, font: bold, color: g ? green : orange });
    page.drawText(t, { x: x + 9, y: y - 35, size: 8, font, color: muted });
  });
  y -= 76;
  page.drawText(
    clean(
      `Average days to recover: ${s.avg_days ?? "-"}  ·  Recovered lines: ${s.recovered_lines}  ·  Written off: ${money(s.written_off)}  ·  Not pursued: ${money(s.not_pursued)}`,
    ),
    { x: 48, y, size: 9, font, color: muted },
  );
  y -= 30;

  const table = (title: string, head: string[], rows: string[][], widths: number[]) => {
    if (y < 140) {
      page = pdf.addPage([612, 792]);
      y = 740;
    }
    page.drawText(title.toUpperCase(), { x: 48, y, size: 9, font: bold, color: orange });
    y -= 18;
    page.drawRectangle({ x: 48, y: y - 5, width: 516, height: 18, color: black });
    let x = 48;
    head.forEach((h, i) => {
      page.drawText(h, { x: x + 4, y, size: 8.5, font: bold, color: white });
      x += widths[i];
    });
    y -= 6;
    page.drawLine({
      start: { x: 48, y },
      end: { x: 564, y },
      thickness: 1.5,
      color: orange,
    });
    y -= 13;
    rows.forEach((r, ri) => {
      if (y < 60) {
        page = pdf.addPage([612, 792]);
        y = 740;
      }
      if (ri % 2 === 1) page.drawRectangle({ x: 48, y: y - 4, width: 516, height: 14, color: zebra });
      x = 48;
      r.forEach((c, i) => {
        page.drawText(clean(c).slice(0, 48), { x: x + 4, y, size: 9, font, color: ink });
        x += widths[i];
      });
      y -= 14;
    });
    if (!rows.length) {
      page.drawText("No data yet.", { x: 48, y, size: 9, font, color: muted });
      y -= 14;
    }
    y -= 16;
  };
  table(
    "By category",
    ["Category", "Lines", "Identified", "Recovered", "Open"],
    s.by_category.map((c) => [
      `${label(c.engine)} · ${label(c.category)}`,
      String(c.lines),
      money(c.identified),
      money(c.recovered),
      money(c.open),
    ]),
    [200, 50, 90, 90, 90],
  );
  table(
    "By month",
    ["Month", "Identified", "Recovered", "Open"],
    s.by_month.map((m) => [m.month, money(m.identified), money(m.recovered), money(m.open)]),
    [120, 130, 130, 130],
  );

  const foot1 =
    "Recovered amounts come from payer payment files (835) or entries made by your team. Identified amounts come from audit findings.";
  const foot2 = "This report contains no patient details.";
  page.drawLine({ start: { x: 48, y: 52 }, end: { x: 564, y: 52 }, color: border, thickness: 0.5 });
  page.drawText(foot1, { x: 48, y: 40, size: 7.5, font, color: muted });
  page.drawText(foot2, { x: 48, y: 30, size: 7.5, font, color: muted });
  pdf.setTitle("REVCONTROL recovery report");
  pdf.setProducer("REVCONTROL by UControl Billing");
  return pdf.save();
}
