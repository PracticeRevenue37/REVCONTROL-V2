// Chart-note PDF inspection: decompress every stream and look for active or hidden content,
// then open the file with unpdf to prove it is intact and not encrypted. Normal compressed
// text PDFs pass; image-only (scanned) PDFs pass as SCANNED.
import { unzlibSync, inflateSync } from "fflate";
import { extractText, getDocumentProxy } from "unpdf";

const MAX_DECODED = 200 * 1024 * 1024; // decompression-bomb guard
const IMAGE_FILTERS = new Set([
  "DCTDecode",
  "JPXDecode",
  "CCITTFaxDecode",
  "JBIG2Decode",
  "RunLengthDecode",
]);
// Name tokens that mean scripts, auto-run/launch actions, attachments, XFA forms or rich media.
const ACTIVE =
  /\/(?:JavaScript|JS|Launch|EmbeddedFiles?|XFA|RichMedia|RichMediaExecute|ImportData|SubmitForm|GoToE|Sound|Movie)\b/;
const ACTION_OPEN =
  /\/(?:OpenAction|AA)\s*<<[^>]*\/S\s*\/(?:JavaScript|Launch|ImportData|SubmitForm|GoToE|Named)\b/;

/** Decode #xx escapes in PDF names so "/Java#53cript" cannot hide "/JavaScript". */
const unhex = (s: string) =>
  s.replace(/#([0-9a-f]{2})/gi, (_m, h) => String.fromCharCode(parseInt(h, 16)));

function a85(b: Uint8Array): Uint8Array {
  const t = new TextDecoder("latin1")
    .decode(b)
    .replace(/\s/g, "")
    .replace(/^<~/, "")
    .replace(/~>.*$/, "");
  const out: number[] = [];
  let group: number[] = [];
  const flush = (n: number) => {
    let v = 0;
    for (let i = 0; i < 5; i++) v = v * 85 + (group[i] ?? 84);
    for (let i = 0; i < n; i++) out.push((v >>> (24 - 8 * i)) & 255);
    group = [];
  };
  for (const ch of t) {
    if (ch === "z" && !group.length) {
      out.push(0, 0, 0, 0);
      continue;
    }
    const c = ch.charCodeAt(0) - 33;
    if (c < 0 || c > 84) throw new Error("bad a85");
    group.push(c);
    if (group.length === 5) flush(4);
  }
  if (group.length) flush(group.length - 1);
  return Uint8Array.from(out);
}
const ahx = (b: Uint8Array) => {
  const h = new TextDecoder("latin1").decode(b).replace(/[\s>].*$|\s/gs, "");
  if (/[^0-9a-f]/i.test(h)) throw new Error("bad hex");
  return Uint8Array.from((h.length % 2 ? h + "0" : h).match(/../g) ?? [], (x) => parseInt(x, 16));
};

function inflate(b: Uint8Array): Uint8Array {
  try {
    return unzlibSync(b);
  } catch {
    return inflateSync(b);
  }
}

export type NotePdfResult = { kind: "PDF" | "SCANNED"; text: string };

export async function inspectNotePdf(bytes: Uint8Array): Promise<NotePdfResult> {
  const raw = new TextDecoder("latin1").decode(bytes);
  if (!raw.startsWith("%PDF-") || !/%%EOF\s*$/.test(raw.slice(-1024)))
    throw new Error("PDF_DAMAGED");
  if (/\/Encrypt\b/.test(unhex(raw))) throw new Error("PDF_ENCRYPTED");
  const parts: string[] = [raw];
  let decoded = 0;
  const re = /(?<!end)stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const dictStart = raw.lastIndexOf("<<", m.index);
    const dict = unhex(raw.slice(dictStart, m.index));
    const start = m.index + m[0].length;
    const end = raw.indexOf("endstream", start);
    if (end < 0) throw new Error("PDF_DAMAGED");
    re.lastIndex = end + 9;
    const filters = [
      ...(dict.match(/\/Filter\s*(\[[^\]]*\]|\/\w+)/)?.[1] ?? "").matchAll(/\/(\w+)/g),
    ].map((x) => x[1]);
    if (!filters.length) continue; // uncompressed: already in raw
    if (filters.every((f) => IMAGE_FILTERS.has(f))) continue; // image data cannot carry PDF objects
    // Text-safe encodings (ASCII85/hex, then Flate) are decoded; anything else fails closed.
    if (filters.some((f) => !["FlateDecode", "ASCII85Decode", "ASCIIHexDecode"].includes(f)))
      throw new Error("PDF_HIDDEN_REJECTED");
    let out: Uint8Array = bytes.subarray(start, end);
    try {
      for (const f of filters)
        out = f === "FlateDecode" ? inflate(out) : f === "ASCII85Decode" ? a85(out) : ahx(out);
    } catch {
      throw new Error("PDF_DAMAGED");
    }
    decoded += out.length;
    if (decoded > MAX_DECODED) throw new Error("PDF_DAMAGED");
    parts.push(new TextDecoder("latin1").decode(out));
  }
  for (const p of parts) {
    const t = unhex(p);
    if (ACTIVE.test(t) || ACTION_OPEN.test(t)) throw new Error("PDF_ACTIVE_REJECTED");
  }
  // Second layer: the PDF library must open it, and must agree there are no scripts or attachments.
  let pdf;
  try {
    pdf = await getDocumentProxy(bytes.slice());
  } catch (e) {
    throw new Error(
      /password/i.test(String((e as Error)?.name ?? e)) ? "PDF_ENCRYPTED" : "PDF_DAMAGED",
    );
  }
  if (await pdf.getJSActions().catch(() => null)) throw new Error("PDF_ACTIVE_REJECTED");
  if (await pdf.getAttachments().catch(() => null)) throw new Error("PDF_ACTIVE_REJECTED");
  const { text } = await extractText(pdf, { mergePages: true });
  const s = String(Array.isArray(text) ? text.join("\n") : text).trim();
  return { kind: s.replace(/\s/g, "").length < 40 ? "SCANNED" : "PDF", text: s };
}
