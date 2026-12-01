/** Content inspection shared by server ingestion paths. Does not trust MIME or extensions. */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const PHI_URL_SECONDS = 300;
/** File/BAA links are issued only after a live access check and opened at once. */
export const OPEN_LINK_SECONDS = 60;
export type UploadKind = "837P" | "835" | "999" | "277CA" | "CSV" | "PDF" | "PNG" | "JPEG";

/** Plain-language reasons for each fixed chart-note rejection code (no file content is ever echoed). */
export const NOTE_REJECT_REASONS: Record<string, string> = {
  FILE_SIZE_REJECTED: "File is empty or larger than 50 MB.",
  ACTIVE_CONTENT_REJECTED: "File contains a program, web page or script, which is not allowed.",
  PDF_CONTENT_REJECTED: "PDF could not be safely checked.",
  PDF_ACTIVE_REJECTED:
    "PDF contains scripts, auto-run or launch actions, attached files or XFA forms, which are not allowed.",
  PDF_HIDDEN_REJECTED: "PDF uses an unusual hidden encoding that cannot be safely checked.",
  PDF_ENCRYPTED: "PDF is password-protected or encrypted. Save it again without a password.",
  PDF_DAMAGED: "PDF is damaged or incomplete.",
  PDF_SCANNED:
    "Scanned note received and checked as safe. Reading scanned pages by AI is not switched on yet, so it is kept but not reviewed.",
  IMAGE_CONTENT_REJECTED: "Image file is damaged or incomplete.",
  NOTE_CONTENT_REJECTED: "File type not recognised. Use PDF (text), DOCX or TXT.",
  TEXT_CONTENT_REJECTED: "Text file is not plain UTF-8 text or contains control characters.",
  DOCX_CONTENT_REJECTED: "Word file is damaged or is not a .docx document.",
  DOCX_ACTIVE_REJECTED:
    "Word file contains macros, embedded objects or external links, which are not allowed.",
  NO_TEXT: "No readable text found (looks scanned). Upload a text PDF, DOCX or TXT export.",
  IMAGE_NEEDS_OCR:
    "Image validated, but approved OCR is not connected. Use a text PDF, DOCX or TXT.",
};

const MAX_DOCX_UNZIPPED = 50 * 1024 * 1024;
/**
 * Chart-note inspection: PDF/PNG/JPEG via inspectUpload, plus TXT (strict UTF-8, no control chars or markup)
 * and DOCX (bounded unzip, must hold word/document.xml, no macros, embeddings, ActiveX or external targets).
 */
export async function inspectChartNote(
  name: string,
  bytes: Uint8Array,
): Promise<UploadKind | "TXT" | "DOCX"> {
  if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES) throw new Error("FILE_SIZE_REJECTED");
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;
  if (isZip) {
    if (!/\.docx$/i.test(name)) throw new Error("ACTIVE_CONTENT_REJECTED");
    const { unzipSync } = await import("fflate");
    const names: string[] = [];
    let total = 0;
    try {
      unzipSync(bytes, {
        filter: (f) => {
          names.push(f.name);
          total += f.originalSize;
          return false;
        },
      });
    } catch {
      throw new Error("DOCX_CONTENT_REJECTED");
    }
    if (total > MAX_DOCX_UNZIPPED || names.length > 500) throw new Error("DOCX_CONTENT_REJECTED");
    if (!names.includes("word/document.xml") || !names.includes("[Content_Types].xml"))
      throw new Error("DOCX_CONTENT_REJECTED");
    if (
      names.some(
        (n) =>
          /vbaProject|vbaData|\/embeddings\/|\/activeX\/|\.(?:exe|dll|js|vbs|bin|ole)$/i.test(n) ||
          n.includes("..") ||
          n.startsWith("/"),
      )
    )
      throw new Error("DOCX_ACTIVE_REJECTED");
    let files: Record<string, Uint8Array>;
    // Decompress the text part too, so a damaged document is refused here rather than later as "no text".
    try {
      files = unzipSync(bytes, {
        filter: (f) => f.name === "word/document.xml" || /(^|\/)_rels\/[^/]*\.rels$/.test(f.name),
      });
    } catch {
      throw new Error("DOCX_CONTENT_REJECTED");
    }
    const dec = new TextDecoder();
    if (
      Object.values(files).some((b) =>
        /TargetMode\s*=\s*"External"|attachedTemplate|oleObject/i.test(dec.decode(b)),
      )
    )
      throw new Error("DOCX_ACTIVE_REJECTED");
    return "DOCX";
  }
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 8));
  const binary =
    /^(%PDF-|MZ|\x7fELF)/.test(head) ||
    (bytes[0] === 137 && bytes[1] === 80) ||
    (bytes[0] === 255 && bytes[1] === 216);
  if (binary || !/\.txt$/i.test(name)) return inspectUpload(bytes, true);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch {
    throw new Error("TEXT_CONTENT_REJECTED");
  }
  if (new RegExp(String.raw`[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]`).test(text))
    throw new Error("TEXT_CONTENT_REJECTED");
  if (/<\s*(?:script|html|svg|iframe)\b/i.test(text)) throw new Error("ACTIVE_CONTENT_REJECTED");
  return "TXT";
}
export function inspectUpload(bytes: Uint8Array, chartNote = false): UploadKind {
  if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES) throw new Error("FILE_SIZE_REJECTED");
  const prefix = Array.from(bytes.slice(0, 8));
  const ascii = new TextDecoder("latin1").decode(bytes);
  // Office/ZIP containers, executables and HTML/SVG scripts are not accepted.
  if (
    new RegExp(String.raw`^(MZ|PK\x03\x04|\x7fELF)`).test(ascii) ||
    /<\s*(?:script|html|svg|iframe)\b/i.test(ascii)
  )
    throw new Error("ACTIVE_CONTENT_REJECTED");
  if (ascii.startsWith("%PDF-")) {
    // Fail closed for compressed streams until a sandboxed PDF scanner is connected.
    if (
      !chartNote ||
      !/%%EOF\s*$/.test(ascii) ||
      /\/(?:JavaScript|JS|OpenAction|AA|Launch|EmbeddedFile|RichMedia|XFA|Encrypt|Filter|ObjStm)\b/i.test(
        ascii,
      ) ||
      /#[0-9a-f]{2}/i.test(ascii)
    )
      throw new Error("PDF_CONTENT_REJECTED");
    return "PDF";
  }
  if (prefix.join(",").startsWith("137,80,78,71,13,10,26,10")) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 8,
      ended = false;
    while (offset + 12 <= bytes.length) {
      const size = view.getUint32(offset),
        type = ascii.slice(offset + 4, offset + 8);
      if (offset + size + 12 > bytes.length) throw new Error("IMAGE_CONTENT_REJECTED");
      offset += size + 12;
      if (type === "IEND") {
        ended = true;
        break;
      }
    }
    if (!chartNote || !ended || offset !== bytes.length) throw new Error("IMAGE_CONTENT_REJECTED");
    return "PNG";
  }
  if (prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255) {
    if (!chartNote || bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217)
      throw new Error("IMAGE_CONTENT_REJECTED");
    return "JPEG";
  }
  if (chartNote) throw new Error("NOTE_CONTENT_REJECTED");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch {
    throw new Error("TEXT_CONTENT_REJECTED");
  }
  if (new RegExp(String.raw`[\x00-\x08\x0b\x0c\x0e-\x1f]`).test(text))
    throw new Error("TEXT_CONTENT_REJECTED");
  if (text.startsWith("ISA")) {
    const separator = text[3],
      terminator = text[105];
    if (
      !separator ||
      !terminator ||
      !text[104] ||
      text.slice(0, 106).split(separator).length !== 17
    )
      throw new Error("EDI_HEADER_REJECTED");
    const segments = text.split(terminator).map((s) => s.trim());
    const transactions = segments
      .filter((s) => s.startsWith(`ST${separator}`))
      .map((s) => s.split(separator)[1]);
    if (!transactions.length || !segments.some((s) => s.startsWith(`IEA${separator}`)))
      throw new Error("EDI_HEADER_REJECTED");
    if (transactions.every((t) => t === "835")) return "835";
    if (transactions.every((t) => t === "999")) return "999";
    if (transactions.every((t) => t === "277") && /005010X214/.test(text)) return "277CA";
    if (transactions.every((t) => t === "837") && /005010X222/.test(text.slice(0, 2048)))
      return "837P";
    throw new Error("EDI_TYPE_REJECTED");
  }
  // Reject spreadsheet formula payloads in any cell (including quoted cells).
  if (
    /(?:^|[,;\t\r\n])\s*"?\s*[=+@]/m.test(text) ||
    /(?:^|[,;\t\r\n])\s*"?\s*-\s*[a-z(]/im.test(text)
  )
    throw new Error("CSV_FORMULA_REJECTED");
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2 || !/[,;\t]/.test(lines[0])) throw new Error("CSV_CONTENT_REJECTED");
  return "CSV";
}
