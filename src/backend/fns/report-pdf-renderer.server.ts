import { PDFDocument, PDFString, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import regular from "@/lib/fonts/outfit-regular";
import heavy from "@/lib/fonts/outfit-bold";
import type { RcmAuditReport, RcmBlock } from "@/data/demoHearingReport";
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
  const black = rgb(0.039, 0.039, 0.039),
    ink = rgb(0.141, 0.129, 0.122),
    muted = rgb(0.369, 0.345, 0.322),
    orange = rgb(0.769, 0.267, 0.059),
    orangeBright = rgb(0.984, 0.573, 0.235),
    cream = rgb(0.937, 0.898, 0.851),
    border = rgb(0.886, 0.851, 0.808),
    zebra = rgb(0.969, 0.953, 0.933),
    white = rgb(1, 1, 1);
  const margin = 48,
    width = 612 - margin * 2,
    bottom = 58;
  let page = pdf.addPage([612, 792]),
    y = 740;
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
  const brand = report.headerBrand || report.brandName;
  const headerRight = `${report.practiceName} · ${report.reportDate}`;
  const drawRunningHeader = () => {
    page.drawRectangle({ x: 0, y: 748, width: 612, height: 44, color: black });
    page.drawRectangle({ x: 0, y: 745, width: 612, height: 3, color: orange });
    const bLines = wrap(brand, bold, 11, 220);
    page.drawText(bLines[0] ?? "", { x: margin, y: 766, font: bold, size: 11, color: white });
    const rLines = wrap(headerRight, font, 8.5, 290);
    const rText = rLines[0] ?? "";
    const rw = font.widthOfTextAtSize(rText, 8.5);
    page.drawText(rText, { x: 612 - margin - rw, y: 767, font, size: 8.5, color: cream });
    y = 724;
  };
  const drawCoverHeader = (eyebrow: string, title: string) => {
    const titleLines = wrap(title, bold, 21, width);
    const subText = [report.practiceName, report.specialtyLine, report.reportDate].filter(Boolean).join(" · ");
    const subLines = wrap(subText, font, 9.5, width);
    const bandH = 92 + titleLines.length * 26 + subLines.length * 14;
    const bandY = 792 - bandH;
    page.drawRectangle({ x: 0, y: bandY, width: 612, height: bandH, color: black });
    page.drawRectangle({ x: 0, y: bandY - 3, width: 612, height: 3, color: orange });
    const bLines = wrap(brand, bold, 12, 240);
    page.drawText(bLines[0] ?? "", { x: margin, y: 762, font: bold, size: 12, color: white });
    const tagLines = wrap(report.tagline || headerRight, font, 8.5, 260);
    const tag = tagLines[0] ?? "";
    page.drawText(tag, { x: 612 - margin - font.widthOfTextAtSize(tag, 8.5), y: 763, font, size: 8.5, color: cream });
    let cy = 734;
    if (eyebrow) {
      for (const line of wrap(eyebrow.toUpperCase(), bold, 8.5, width)) {
        page.drawText(line, { x: margin, y: cy, font: bold, size: 8.5, color: orangeBright });
        cy -= 13;
      }
      cy -= 12;
    }
    for (const line of titleLines) {
      page.drawText(line, { x: margin, y: cy, font: bold, size: 21, color: white });
      cy -= 26;
    }
    cy -= 2;
    for (const line of subLines) {
      page.drawText(line, { x: margin, y: cy, font, size: 9.5, color: cream });
      cy -= 14;
    }
    y = bandY - 20;
  };
  const next = () => {
    page = pdf.addPage([612, 792]);
    drawRunningHeader();
  };
  const text = (value: string, f = font, size = 10, color = ink, xOffset = 0) => {
    for (const line of wrap(value, f, size, width)) {
      if (y < bottom + size + 3) next();
      page.drawText(line, { x: margin + xOffset, y, font: f, size, color });
      y -= size + 4;
    }
    y -= 4;
  };
  const drawStatRow = (stats: RcmBlock[], maxCols: number) => {
    for (let start = 0; start < stats.length; start += maxCols) {
      const row = stats.slice(start, start + maxCols);
      const cols = row.length;
      const gap = 10;
      const cardW = (width - gap * (cols - 1)) / cols;
      const valSize = cols >= 4 ? 14 : 16;
      const prepared = row.map((s) => ({
        val: wrap(s.value ?? "", bold, valSize, cardW - 18),
        lbl: s.detail ? wrap(s.detail, font, 8.5, cardW - 18) : [],
      }));
      const cardH = Math.max(
        56,
        ...prepared.map((c) => 20 + c.val.length * (valSize + 4) + c.lbl.length * 11.5),
      );
      if (y - cardH < bottom) next();
      prepared.forEach((c, i) => {
        const cx = margin + i * (cardW + gap);
        const cy = y - cardH;
        page.drawRectangle({ x: cx, y: cy, width: cardW, height: cardH, color: white, borderColor: border, borderWidth: 0.75 });
        page.drawRectangle({ x: cx, y: y - 3, width: cardW, height: 3, color: orange });
        let ty = y - 20;
        for (const l of c.val) {
          page.drawText(l, { x: cx + 9, y: ty, font: bold, size: valSize, color: orange });
          ty -= valSize + 4;
        }
        ty -= 2;
        for (const l of c.lbl) {
          page.drawText(l, { x: cx + 9, y: ty, font, size: 8.5, color: muted });
          ty -= 11.5;
        }
      });
      y -= cardH + 12;
    }
  };
  const drawCard = (title: string | undefined, bodyLines: string[], accentBar = true) => {
    const innerW = width - 24;
    const tLines = title ? wrap(title, bold, 10, innerW) : [];
    const bLines = bodyLines.flatMap((b) => wrap(b, font, 9, innerW));
    const cardH = 18 + tLines.length * 14 + bLines.length * 12.5 + (tLines.length && bLines.length ? 4 : 0);
    if (cardH > 620) {
      if (title) text(title, bold, 10, orange);
      for (const b of bodyLines) text(b, font, 9, ink);
      return;
    }
    if (y - cardH < bottom) next();
    const cy = y - cardH;
    page.drawRectangle({ x: margin, y: cy, width, height: cardH, color: white, borderColor: border, borderWidth: 0.75 });
    if (accentBar) page.drawRectangle({ x: margin, y: cy, width: 3, height: cardH, color: orange });
    let ty = y - 16;
    for (const l of tLines) {
      page.drawText(l, { x: margin + 12, y: ty, font: bold, size: 10, color: orange });
      ty -= 14;
    }
    if (tLines.length && bLines.length) ty -= 3;
    for (const l of bLines) {
      page.drawText(l, { x: margin + 12, y: ty, font, size: 9, color: ink });
      ty -= 12.5;
    }
    y -= cardH + 10;
  };
  for (const [index, logical] of report.pages.entries()) {
    if (index === 0) {
      drawCoverHeader(logical.eyebrow, logical.title);
    } else {
      next();
      if (logical.eyebrow) text(logical.eyebrow.toUpperCase(), bold, 8.5, orange);
      text(logical.title, bold, 17, black);
      y -= 4;
    }
    let headers: string[] = [];
    let widths: number[] = [];
    let rowIdx = 0;
    // Column spans: the block's fixed fractions when they match the header count, otherwise equal columns.
    const spans = (n: number) => {
      const fractions = widths.length === n ? widths : Array.from({ length: n }, () => 1 / n);
      let x = 0;
      return fractions.map((f) => {
        const span = { x, w: f * width };
        x += span.w;
        return span;
      });
    };
    const tableRow = (cells: string[], heading = false, details: (string | null)[] = []) => {
      const n = Math.max(1, headers.length || cells.length);
      const cols = spans(n);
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
          (cols[i]?.w ?? width / n) - 8,
        ),
      );
      // Optional smaller detail under the cell's main text (never on the header row).
      const details7 = cells.map((_, i) =>
        !heading && details[i] ? wrap(details[i] as string, font, 6.8, (cols[i]?.w ?? width / n) - 8) : [],
      );
      const cellHeight = (i: number) =>
        Math.max(lines[i]?.length ?? 0, 1) * 11 + (details7[i]?.length ? details7[i].length * 9 + 3 : 0);
      const height = Math.max(...cells.map((_, i) => cellHeight(i)), 1) + 10;
      if (height > 630) throw new Error("REPORT_PDF_ROW_TOO_LARGE");
      if (y - height < bottom) {
        next();
        if (!heading) tableRow(headers, true);
      }
      const rowY = y - height;
      if (heading) {
        page.drawRectangle({ x: margin, y: rowY, width, height, color: black });
      } else if (rowIdx % 2 === 1) {
        page.drawRectangle({ x: margin, y: rowY, width, height, color: zebra });
      }
      cells.forEach((_, i) => {
        const x = margin + 5 + (cols[i]?.x ?? 0);
        (lines[i] ?? []).forEach((line, j) =>
          page.drawText(line, {
            x,
            y: y - 12 - j * 11,
            font: heading ? bold : font,
            size: 8,
            color: heading ? white : ink,
          }),
        );
        const detailTop = y - 12 - Math.max(lines[i]?.length ?? 0, 1) * 11 - 3;
        (details7[i] ?? []).forEach((line, j) =>
          page.drawText(line, { x, y: detailTop - j * 9, font, size: 6.8, color: muted }),
        );
      });
      y -= height;
      page.drawLine({
        start: { x: margin, y },
        end: { x: margin + width, y },
        color: heading ? orange : border,
        thickness: heading ? 1.5 : 0.5,
      });
      if (!heading) rowIdx += 1;
    };
    const blocks = logical.blocks;
    for (let bi = 0; bi < blocks.length; bi++) {
      const block = blocks[bi];
      if (!block) continue;
      if (block.kind === "stat") {
        const group: RcmBlock[] = [block];
        while (blocks[bi + 1]?.kind === "stat") {
          group.push(blocks[++bi]!);
        }
        drawStatRow(group, index === 0 ? 4 : 3);
        continue;
      }
      if (block.kind === "arBar") {
        // Same five aging roles as report.css; never use the recovery-green role for aging.
        const colors = [rgb(0.196, 0.404, 0.475), rgb(0.098, 0.471, 0.561), rgb(0.063, 0.333, 0.412), rgb(0.541, 0.353, 0), rgb(0.706, 0.255, 0.055)];
        const items = block.items ?? [];
        const total = items.reduce((sum, item) => sum + (item.value ?? 0), 0) || 1;
        if (y < bottom + 120) next();
        let x = margin;
        items.forEach((item, i) => {
          const segmentWidth = width * (item.value ?? 0) / total;
          const color = colors[i % colors.length] ?? orange;
          page.drawRectangle({ x, y: y - 22, width: segmentWidth, height: 22, color });
          if (item.text && font.widthOfTextAtSize(item.text, 8) + 8 < segmentWidth)
            page.drawText(item.text, { x: x + 4, y: y - 15, size: 8, font, color: white });
          x += segmentWidth;
        });
        y -= 36;
        items.forEach((item, i) => {
          page.drawRectangle({ x: margin, y: y - 1, width: 7, height: 7, color: colors[i % colors.length] ?? orange });
          const lbl = wrap(item.label ?? "", font, 9, width - 16)[0] ?? "";
          page.drawText(lbl, { x: margin + 12, y, font, size: 9, color: ink });
          y -= 14;
        });
        y -= 8;
        continue;
      }
      if (block.kind === "columns") {
        headers = block.cells ?? [];
        widths = block.widths ?? [];
        rowIdx = 0;
        tableRow(headers, true);
        continue;
      }
      if (block.kind === "row") {
        tableRow(block.cells ?? [], false, block.details ?? []);
        continue;
      }
      if (block.kind === "callout" || block.kind === "approach" || block.kind === "action") {
        const body = [block.detail, ...(block.extra ?? [])].filter((s): s is string => Boolean(s));
        drawCard(block.value, body, true);
        continue;
      }
      if (block.kind === "info") {
        const items = block.items ?? [];
        const colW = (width - 20) / 2;
        for (let idx = 0; idx < items.length; idx += 2) {
          const pair = items.slice(idx, idx + 2).map((item) => ({
            lbl: item.label ? wrap(item.label.toUpperCase(), bold, 8.5, colW) : [],
            txt: item.text ? wrap(item.text, font, 9.5, colW) : [],
          }));
          const rowH = Math.max(24, ...pair.map((p) => p.lbl.length * 12 + p.txt.length * 13 + 8));
          if (y - rowH < bottom) next();
          pair.forEach((p, col) => {
            const cx = margin + col * (colW + 20);
            let ty = y;
            for (const l of p.lbl) {
              page.drawText(l, { x: cx, y: ty, font: bold, size: 8.5, color: orange });
              ty -= 12;
            }
            for (const l of p.txt) {
              page.drawText(l, { x: cx, y: ty, font, size: 9.5, color: ink });
              ty -= 13;
            }
          });
          y -= rowH + 6;
        }
        continue;
      }
      if (block.kind === "score") {
        const extra = (block.extra ?? []).filter(Boolean);
        const rightLines = extra.slice(1).flatMap((s) => wrap(s, font, 9.5, width - 118));
        const boxH = Math.max(66, 18 + rightLines.length * 13);
        if (y - boxH < bottom) next();
        const by = y - boxH;
        page.drawRectangle({ x: margin, y: by, width: 102, height: boxH, color: black });
        page.drawRectangle({ x: margin, y: y - 3, width: 102, height: 3, color: orange });
        const val = wrap(block.value ?? "", bold, 24, 90)[0] ?? "";
        page.drawText(val, { x: margin + 12, y: y - 32, font: bold, size: 24, color: white });
        if (block.detail) {
          const det = wrap(block.detail, font, 8.5, 90)[0] ?? "";
          page.drawText(det, { x: margin + 12, y: y - 46, font, size: 8.5, color: cream });
        }
        if (extra[0]) {
          const gr = wrap(extra[0], bold, 8.5, 90)[0] ?? "";
          page.drawText(gr, { x: margin + 12, y: y - 58, font: bold, size: 8.5, color: orangeBright });
        }
        let ry = y - 16;
        for (const l of rightLines) {
          page.drawText(l, { x: margin + 114, y: ry, font, size: 9.5, color: ink });
          ry -= 13;
        }
        y -= boxH + 12;
        continue;
      }
      if (block.kind === "scoreRow" && block.score !== undefined) {
        const tLines = wrap(block.value ?? "", bold, 9.5, width - 170);
        const dLines = block.detail ? wrap(block.detail, font, 8.5, width - 170) : [];
        const rowH = Math.max(28, tLines.length * 13 + dLines.length * 11 + 8);
        if (y - rowH < bottom) next();
        let ty = y - 12;
        for (const l of tLines) {
          page.drawText(l, { x: margin, y: ty, font: bold, size: 9.5, color: black });
          ty -= 13;
        }
        for (const l of dLines) {
          page.drawText(l, { x: margin, y: ty, font, size: 8.5, color: muted });
          ty -= 11;
        }
        const barX = margin + width - 155;
        const barY = y - 15;
        page.drawRectangle({ x: barX, y: barY, width: 110, height: 6, color: border });
        page.drawRectangle({ x: barX, y: barY, width: Math.max(0, Math.min(10, block.score)) * 11, height: 6, color: orange });
        const scText = wrap(`${block.score} / 10`, bold, 9.5, 42)[0] ?? "";
        page.drawText(scText, { x: barX + 118, y: barY - 1, font: bold, size: 9.5, color: orange });
        y -= rowH;
        page.drawLine({ start: { x: margin, y }, end: { x: margin + width, y }, color: border, thickness: 0.5 });
        y -= 4;
        continue;
      }
      if (block.kind === "cta") {
        const tLines = block.value ? wrap(block.value, bold, 12, width - 28) : [];
        const dLines = block.detail ? wrap(block.detail, font, 9, width - 28) : [];
        const extras = (block.extra ?? []).filter(Boolean).flatMap((e) => wrap(e, font, 8.5, width - 28));
        const hasLink = BOOKING_URL.startsWith("https://");
        const boxH = 22 + tLines.length * 16 + dLines.length * 12.5 + extras.length * 12 + (hasLink ? 18 : 0);
        if (y - boxH < bottom) next();
        const cy = y - boxH;
        page.drawRectangle({ x: margin, y: cy, width, height: boxH, color: black });
        page.drawRectangle({ x: margin, y: y - 3, width, height: 3, color: orange });
        let ty = y - 18;
        for (const l of tLines) {
          page.drawText(l, { x: margin + 14, y: ty, font: bold, size: 12, color: white });
          ty -= 16;
        }
        for (const l of dLines) {
          page.drawText(l, { x: margin + 14, y: ty, font, size: 9, color: cream });
          ty -= 12.5;
        }
        for (const l of extras) {
          page.drawText(l, { x: margin + 14, y: ty, font, size: 8.5, color: cream });
          ty -= 12;
        }
        if (hasLink) {
          const label = "Book a review call";
          const lw = bold.widthOfTextAtSize(label, 10);
          page.drawText(label, { x: margin + 14, y: ty - 2, font: bold, size: 10, color: orangeBright });
          const link = pdf.context.obj({
            Type: "Annot", Subtype: "Link", Rect: [margin + 14, ty - 4, margin + 14 + lw, ty + 10],
            Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(BOOKING_URL) },
          });
          page.node.addAnnot(pdf.context.register(link));
        }
        y -= boxH + 12;
        continue;
      }
      if (block.value)
        text(
          `${block.number ? `${block.number}. ` : ""}${block.value}`,
          ["heading", "finding", "recommendation", "team", "contact"].includes(
            block.kind,
          )
            ? bold
            : font,
          block.kind === "heading" ? 12 : 10,
          ["finding", "recommendation"].includes(block.kind) ? orange : black,
        );
      if (block.detail) text(block.detail, font, 9.5, ink);
      if (block.score !== undefined) {
        if (y < bottom + 30) next();
        page.drawRectangle({
          x: margin,
          y: y - 6,
          width: Math.max(0, Math.min(10, block.score)) * 24,
          height: 5,
          color: orange,
        });
        y -= 20;
        text(`${block.score} / 10`, bold, 10, orange);
      }
      for (const extra of block.extra ?? []) if (extra) text(extra, font, 9.5, muted);
      if (block.timing) text(block.timing, bold, 8.5, orange);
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
    p.drawLine({ start: { x: margin, y: 44 }, end: { x: margin + width, y: 44 }, color: border, thickness: 0.5 });
    const pageStr = `${i + 1} / ${total}`;
    p.drawText(pageStr, { x: 612 - margin - bold.widthOfTextAtSize(pageStr, 8.5), y: 30, font: bold, size: 8.5, color: black });
    const foot = wrap(report.footer.slice(0, 95), font, 8, width - 60)[0] ?? "";
    p.drawText(foot, {
      x: margin,
      y: 30,
      font,
      size: 8,
      color: muted,
    });
  });
  pdf.setTitle(reportPrintTitle(report.practiceName, report.reportDate));
  return pdf.save();
}
