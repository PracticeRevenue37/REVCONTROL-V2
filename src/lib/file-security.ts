/** Content inspection shared by server ingestion paths. Does not trust MIME or extensions. */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const PHI_URL_SECONDS = 300;
/** File/BAA links are issued only after a live access check and opened at once. */
export const OPEN_LINK_SECONDS = 60;
export type UploadKind = '837P' | '835' | 'CSV' | 'PDF' | 'PNG' | 'JPEG';
export function inspectUpload(bytes: Uint8Array, chartNote = false): UploadKind {
  if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES) throw new Error('FILE_SIZE_REJECTED');
  const prefix = Array.from(bytes.slice(0, 8));
  const ascii = new TextDecoder('latin1').decode(bytes);
  // Office/ZIP containers, executables and HTML/SVG scripts are not accepted.
  if (/^(MZ|PK\x03\x04|\x7fELF)/.test(ascii) || /<\s*(?:script|html|svg|iframe)\b/i.test(ascii)) throw new Error('ACTIVE_CONTENT_REJECTED');
  if (ascii.startsWith('%PDF-')) {
    // Fail closed for compressed streams until a sandboxed PDF scanner is connected.
    if (!chartNote || !/%%EOF\s*$/.test(ascii) || /\/(?:JavaScript|JS|OpenAction|AA|Launch|EmbeddedFile|RichMedia|XFA|Encrypt|Filter|ObjStm)\b/i.test(ascii) || /#[0-9a-f]{2}/i.test(ascii)) throw new Error('PDF_CONTENT_REJECTED');
    return 'PDF';
  }
  if (prefix.join(',').startsWith('137,80,78,71,13,10,26,10')) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 8, ended = false;
    while (offset + 12 <= bytes.length) {
      const size = view.getUint32(offset), type = ascii.slice(offset + 4, offset + 8);
      if (offset + size + 12 > bytes.length) throw new Error('IMAGE_CONTENT_REJECTED');
      offset += size + 12;
      if (type === 'IEND') { ended = true; break; }
    }
    if (!chartNote || !ended || offset !== bytes.length) throw new Error('IMAGE_CONTENT_REJECTED');
    return 'PNG';
  }
  if (prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255) {
    if (!chartNote || bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217) throw new Error('IMAGE_CONTENT_REJECTED');
    return 'JPEG';
  }
  if (chartNote) throw new Error('NOTE_CONTENT_REJECTED');
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, ''); } catch { throw new Error('TEXT_CONTENT_REJECTED'); }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) throw new Error('TEXT_CONTENT_REJECTED');
  if (text.startsWith('ISA')) {
    const separator = text[3], terminator = text[105];
    if (!separator || !terminator || !text[104] || text.slice(0, 106).split(separator).length !== 17) throw new Error('EDI_HEADER_REJECTED');
    const segments = text.split(terminator).map(s => s.trim());
    const transactions = segments.filter(s => s.startsWith(`ST${separator}`)).map(s => s.split(separator)[1]);
    if (!transactions.length || !segments.some(s => s.startsWith(`IEA${separator}`))) throw new Error('EDI_HEADER_REJECTED');
    if (transactions.every(t => t === '835')) return '835';
    if (transactions.every(t => t === '837') && /005010X222/.test(text.slice(0, 2048))) return '837P';
    throw new Error('EDI_TYPE_REJECTED');
  }
  // Reject spreadsheet formula payloads in any cell (including quoted cells).
  if (/(?:^|[,;\t\r\n])\s*"?\s*[=+@]/m.test(text) || /(?:^|[,;\t\r\n])\s*"?\s*-\s*[a-z(]/im.test(text)) throw new Error('CSV_FORMULA_REJECTED');
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2 || !/[,;\t]/.test(lines[0])) throw new Error('CSV_CONTENT_REJECTED');
  return 'CSV';
}