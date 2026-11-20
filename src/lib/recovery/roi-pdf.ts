import type { RecoverySummary } from "./types";

const money = (n: unknown) =>
  "$" +
  Number(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const label = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Branded client ROI PDF. Aggregates only: no claim numbers, patient names or other patient details. */
export async function buildRoiPdf(s: RecoverySummary, generatedOn: string): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.07, 0.07),
    muted = rgb(0.36, 0.4, 0.46),
    orange = rgb(0.95, 0.42, 0.09),
    green = rgb(0.02, 0.47, 0.34);
  const clean = (t: string) => t.replace(/[–—·]/g, "-").replace(/[^\x20-\x7E]/g, "");
  let page = pdf.addPage([612, 792]);
  let y = 792;
  page.drawRectangle({ x: 0, y: 742, width: 612, height: 50, color: ink });
  page.drawText("REVCONTROL", { x: 48, y: 760, size: 16, font: bold, color: rgb(1, 1, 1) });
  page.drawText("by UControl Billing", {
    x: 132,
    y: 761,
    size: 9,
    font,
    color: rgb(0.85, 0.85, 0.85),
  });
  page.drawRectangle({ x: 0, y: 738, width: 612, height: 4, color: orange });
  y = 705;
  page.drawText(clean("Recovery report"), { x: 48, y, size: 20, font: bold, color: ink });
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
      width: 120,
      height: 58,
      borderColor: rgb(0.85, 0.85, 0.85),
      borderWidth: 1,
    });
    page.drawText(t, { x: x + 8, y: y - 4, size: 8, font, color: muted });
    page.drawText(clean(v), { x: x + 8, y: y - 30, size: 14, font: bold, color: g ? green : ink });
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
    page.drawText(title, { x: 48, y, size: 12, font: bold, color: ink });
    y -= 18;
    let x = 48;
    head.forEach((h, i) => {
      page.drawText(h, { x, y, size: 8.5, font: bold, color: muted });
      x += widths[i];
    });
    y -= 6;
    page.drawLine({
      start: { x: 48, y },
      end: { x: 564, y },
      thickness: 0.5,
      color: rgb(0.8, 0.8, 0.8),
    });
    y -= 13;
    for (const r of rows) {
      if (y < 60) {
        page = pdf.addPage([612, 792]);
        y = 740;
      }
      x = 48;
      r.forEach((c, i) => {
        page.drawText(clean(c).slice(0, 48), { x, y, size: 9, font, color: ink });
        x += widths[i];
      });
      y -= 14;
    }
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

  const foot =
    "Recovered amounts come from payer payment files (835) or entries made by your team. Identified amounts come from audit findings. This report contains no patient details.";
  page.drawText(foot.slice(0, 120), { x: 48, y: 40, size: 7.5, font, color: muted });
  page.drawText(foot.slice(120), { x: 48, y: 30, size: 7.5, font, color: muted });
  pdf.setTitle("REVCONTROL recovery report");
  pdf.setProducer("REVCONTROL by UControl Billing");
  return pdf.save();
}
