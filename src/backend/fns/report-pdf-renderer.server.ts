import { PDFDocument, PDFString, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import regular from "./fonts/baa-regular";
import heavy from "./fonts/baa-bold";
import type { RcmAuditReport } from "@/data/demoHearingReport";
import { maskAcct, maskName } from "@/lib/phi-mask";
import { reportWording } from "@/lib/report-wording";
import { BOOKING_URL } from "@/lib/constants";
import { reportPrintTitle } from "@/lib/report-display";

/** Same-host direct drawing; never invokes a browser or external PDF service. */
export async function renderReportPdf(report: RcmAuditReport): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const font = await pdf.embedFont(decode(regular), { subset: true, features: { liga: false } });
  const bold = await pdf.embedFont(decode(heavy), { subset: true, features: { liga: false } });
  const ink = rgb(0.067, 0.067, 0.067),
    accent = rgb(0.949, 0.416, 0.129);
  const width = 504,
    bottom = 65;
  let page = pdf.addPage([612, 792]),
    y = 738;
  const wrap = (text: string, f: PDFFont, size: number, w: number) => {
    const chars = new Set(f.getCharacterSet());
    const clean = reportWording(text).replace(/\*\*/g, "");
    if ([...clean].some((c) => c !== "\n" && !chars.has(c.codePointAt(0) ?? 0)))
      throw new Error("REPORT_PDF_UNSUPPORTED_CHARACTER");
    const lines: string[] = [];
    for (const paragraph of clean.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        if (line && f.widthOfTextAtSize(`${line} ${word}`, size) > w) {
          lines.push(line);
          line = "";
        }
        for (const char of word) {
          if (f.widthOfTextAtSize(line + char, size) > w) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
        line += " ";
      }
      lines.push(line.trimEnd());
    }
    return lines;
  };
  const next = () => {
    page = pdf.addPage([612, 792]);
    y = 738;
  };
  const text = (value: string, f = font, size = 10.5) => {
    for (const line of wrap(value, f, size, width)) {
      if (y < bottom + size + 3) next();
      page.drawText(line, { x: 54, y, font: f, size, color: ink });
      y -= size + 4;
    }
    y -= 5;
  };
  for (const [index, logical] of report.pages.entries()) {
    if (index) next();
    text(report.headerBrand || report.brandName, bold, 12);
    text(`${report.practiceName} · ${report.reportDate}`, font, 9);
    text(logical.eyebrow, bold, 9);
    text(logical.title, bold, 18);
    let headers: string[] = [];
    const tableRow = (cells: string[], heading = false) => {
      const n = Math.max(1, headers.length || cells.length),
        cellWidth = width / n;
      const lines = cells.map((c, i) =>
        wrap(
          heading
            ? c
            : /^patient/i.test(headers[i] ?? "")
              ? maskName(c)
              : /^acc(t|ount)/i.test(headers[i] ?? "")
                ? maskAcct(c)
                : c,
          heading ? bold : font,
          8,
          cellWidth - 8,
        ),
      );
      const height = Math.max(...lines.map((r) => r.length), 1) * 11 + 8;
      if (height > 630) throw new Error("REPORT_PDF_ROW_TOO_LARGE");
      if (y - height < bottom) {
        next();
        if (!heading) tableRow(headers, true);
      }
      lines.forEach((rows, i) =>
        rows.forEach((line, j) =>
          page.drawText(line, {
            x: 58 + i * cellWidth,
            y: y - 12 - j * 11,
            font: heading ? bold : font,
            size: 8,
            color: ink,
          }),
        ),
      );
      y -= height;
      page.drawLine({
        start: { x: 54, y },
        end: { x: 558, y },
        color: accent,
        thickness: heading ? 1 : 0.25,
      });
    };
    for (const block of logical.blocks) {
      if (block.kind === "arBar") {
        // Same five aging roles as report.css; never use the recovery-green role for aging.
        const colors = [rgb(0.196, 0.404, 0.475), rgb(0.098, 0.471, 0.561), rgb(0.063, 0.333, 0.412), rgb(0.541, 0.353, 0), rgb(0.706, 0.255, 0.055)];
        const items = block.items ?? [];
        const total = items.reduce((sum, item) => sum + (item.value ?? 0), 0) || 1;
        if (y < bottom + 120) next();
        let x = 54;
        items.forEach((item, i) => {
          const segmentWidth = width * (item.value ?? 0) / total;
          const color = colors[i % colors.length] ?? accent;
          page.drawRectangle({ x, y: y - 22, width: segmentWidth, height: 22, color });
          if (item.text && font.widthOfTextAtSize(item.text, 8) + 8 < segmentWidth)
            page.drawText(item.text, { x: x + 4, y: y - 15, size: 8, font, color: rgb(1, 1, 1) });
          x += segmentWidth;
        });
        y -= 40;
        items.forEach((item, i) => {
          page.drawRectangle({ x: 54, y: y - 1, width: 7, height: 7, color: colors[i % colors.length] ?? accent });
          page.drawText(reportWording(item.label ?? ""), { x: 66, y, font, size: 9, color: ink });
          y -= 15;
        });
        y -= 8;
        continue;
      }
      if (block.kind === "columns") {
        headers = block.cells ?? [];
        tableRow(headers, true);
        continue;
      }
      if (block.kind === "row") {
        tableRow(block.cells ?? []);
        continue;
      }
      if (block.value)
        text(
          `${block.number ? `${block.number}. ` : ""}${block.value}`,
          ["heading", "stat", "score", "scoreRow", "finding", "recommendation", "action"].includes(
            block.kind,
          )
            ? bold
            : font,
          block.kind === "stat" || block.kind === "score" ? 16 : 10.5,
        );
      if (block.detail) text(block.detail);
      if (block.kind === "cta" && BOOKING_URL.startsWith("https://")) {
        if (y < bottom + 20) next();
        const label = "Book a review call";
        const link = pdf.context.obj({
          Type: "Annot", Subtype: "Link", Rect: [54, y - 2, 54 + bold.widthOfTextAtSize(label, 10.5), y + 12],
          Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(BOOKING_URL) },
        });
        page.node.addAnnot(pdf.context.register(link));
        text(label, bold);
      }
      if (block.score !== undefined) {
        if (y < bottom + 30) next();
        page.drawRectangle({
          x: 54,
          y: y - 6,
          width: Math.max(0, Math.min(10, block.score)) * 24,
          height: 5,
          color: accent,
        });
        y -= 20;
        text(`${block.score} / 10`, bold);
      }
      for (const extra of block.extra ?? []) if (extra) text(extra);
      if (block.timing) text(block.timing, bold, 9);
      for (const item of block.items ?? [])
        text(
          [item.label, item.text, item.value === undefined ? "" : String(item.value)]
            .filter(Boolean)
            .join(" · "),
        );
    }
  }
  const total = pdf.getPageCount();
  pdf.getPages().forEach((p, i) => {
    p.drawText(`${i + 1} / ${total}`, { x: 525, y: 30, font, size: 9, color: ink });
    p.drawText(reportWording(report.footer).slice(0, 90), {
      x: 54,
      y: 30,
      font,
      size: 8,
      color: ink,
    });
  });
  pdf.setTitle(reportPrintTitle(report.practiceName, report.reportDate));
  return pdf.save();
}
